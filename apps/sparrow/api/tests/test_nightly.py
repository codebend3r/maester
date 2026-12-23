"""The nightly job: its rules, its repairs, its moves and what it unmonitors, over fake arrs."""

import json

import httpx
import pytest
import respx

from sparrow.clients import RadarrClient
from sparrow.clients.arr import Child, FakeLidarrClient, Health, LidarrClient
from sparrow.clients.arr_records import RootFolder
from sparrow.clients.base import ClientError, parse
from sparrow.clients.radarr import Collection, FakeRadarrClient
from sparrow.clients.sonarr import FakeSonarrClient
from sparrow.nightly.classify import (
    MOVIE_DESTINATIONS,
    TV_DESTINATIONS,
    Item,
    destination_path,
    first_movie_kind,
    first_tv_kind,
    movie_candidates,
    tv_candidates,
)
from sparrow.nightly.collections import COLLECTION_ROOT_CHECK, repair_collection_roots
from sparrow.nightly.organize import Organized, make_decide, organize_requests
from sparrow.nightly.paths import InvalidPath, Outcome, repair_invalid_paths
from sparrow.nightly.raven import RescanReport, rescan_libraries
from sparrow.nightly.report import InstanceReport, needs_attention, plain_summary
from sparrow.nightly.run import Nightly, nightlies, run
from sparrow.nightly.untrack import Untracked, untrack_downloaded

SCANNING = RescanReport(libraries=21)
RAVEN = {"RAVEN_URL": "http://raven.test", "RAVEN_SCAN_API_KEY": "key"}
RESCAN = "http://raven.test/api/scans/nightly"


def item(**overrides):
    fields = {
        "id": 1,
        "title": "Title",
        "path": "/Vermithor/TV/Requests/The Messiah",
        "monitored": True,
        "file_count": 0,
        "runtime": 45,
        "record": {},
    }
    return Item(**{**fields, **overrides})


# The rules.


def test_a_plain_drama_is_only_tv():
    assert tv_candidates(item(genres=("Drama",))) == []
    assert first_tv_kind(item(genres=("Drama",))) == "tv"


def test_a_half_hour_comedy_is_a_sitcom_a_half_hour_action_comedy_is_not():
    assert tv_candidates(item(genres=("Comedy",), runtime=22)) == ["sitcom"]
    assert tv_candidates(item(genres=("Comedy", "Action"), runtime=30)) == []


def test_a_docuseries_about_anime_is_a_documentary_not_anime():
    assert tv_candidates(item(genres=("Anime", "Documentary"))) == ["documentary"]


def test_a_title_that_fits_several_kinds_lists_them_in_rank_order():
    assert tv_candidates(item(genres=("Animation", "Children"))) == ["kids", "animation"]


def test_only_a_first_genre_of_documentary_files_a_movie_as_a_documentary():
    assert first_movie_kind(item(genres=("Documentary",))) == "documentary"
    assert first_movie_kind(item(genres=("Crime", "Documentary"))) == "movie"


def test_a_second_genre_of_documentary_family_or_animation_is_a_call_to_check():
    assert movie_candidates(item(genres=("Crime", "Documentary"))) == ["documentary"]
    assert movie_candidates(item(genres=("Drama",))) == []


def test_a_show_skips_its_leading_article_for_the_letter_folder():
    assert (
        destination_path("sonarr", item(), TV_DESTINATIONS["tv"]) == "/Vermithor/TV/M/The Messiah"
    )


def test_a_movie_folder_keeps_its_article_and_a_digit_goes_to_hash():
    movie = MOVIE_DESTINATIONS["movie"]
    beast = item(path="/Meleys/Movies/Requests/Beast, The (2026)")
    dates = item(path="/Meleys/Movies/Requests/12 Dates of Christmas, The (2006)")
    assert destination_path("radarr", beast, movie) == "/Meleys/Movies/B/Beast, The (2026)"
    assert (
        destination_path("radarr", dates, movie)
        == "/Meleys/Movies/#/12 Dates of Christmas, The (2006)"
    )


def test_a_flat_root_takes_no_letter_folder():
    mini = TV_DESTINATIONS["mini"]
    assert destination_path("sonarr", item(), mini) == "/Vermithor/Mini-Series/The Messiah"


# The instances and the client.


def test_each_url_pairs_with_its_key_and_optional_requests_root():
    found = nightlies(
        {
            "SONARR_VERMITHOR_URL": "http://nas:8989/",
            "SONARR_VERMITHOR_API_KEY": "a",
            "SONARR_VERMITHOR_REQUESTS": "/Vermithor/TV/Requests",
            "LIDARR_VERMITHOR_URL": "http://nas:8686",
            "LIDARR_VERMITHOR_API_KEY": "b",
            "RADARR_MELEYS_URL": "http://nas:7878",
            "SABNZBD_MELEYS_URL": "http://nas:8080",
            "SABNZBD_MELEYS_API_KEY": "c",
        }
    )
    assert [(n.label, n.arr.base_url, n.requests_root) for n in found] == [
        ("lidarr VERMITHOR", "http://nas:8686", None),
        ("sonarr VERMITHOR", "http://nas:8989", "/Vermithor/TV/Requests"),
    ]


@respx.mock
async def test_a_locked_database_is_asked_again_and_any_other_failure_raises(monkeypatch):
    async def no_wait(seconds):
        return None

    monkeypatch.setattr("sparrow.clients.arr.asyncio.sleep", no_wait)
    locked = {"message": "database is locked", "description": "System.Data.SQLite..."}
    route = respx.get("http://arr.test/api/v3/health").mock(
        side_effect=[httpx.Response(500, json=locked), httpx.Response(200, json=[])]
    )
    arr = RadarrClient("test", "http://arr.test", "key", locked_retries=6)
    assert await arr.health() == []
    assert route.call_count == 2
    respx.get("http://arr.test/api/v3/command").respond(404, text="nope")
    with pytest.raises(ClientError, match="404"):
        await arr.commands()


@respx.mock
async def test_a_read_the_arr_was_too_busy_to_answer_is_asked_again_but_a_write_is_not(monkeypatch):
    async def no_wait(seconds):
        return None

    monkeypatch.setattr("sparrow.clients.arr.asyncio.sleep", no_wait)
    arr = RadarrClient("test", "http://arr.test", "key", dropped_retries=2)
    read = respx.get("http://arr.test/api/v3/health").mock(
        side_effect=[httpx.ReadTimeout(""), httpx.ReadError(""), httpx.Response(200, json=[])]
    )
    assert await arr.health() == []
    assert read.call_count == 3
    stuck = respx.get("http://arr.test/api/v3/command").mock(side_effect=httpx.ReadTimeout(""))
    with pytest.raises(ClientError, match="ReadTimeout"):
        await arr.commands()
    assert stuck.call_count == 3
    write = respx.put("http://arr.test/api/v3/movie/editor").mock(side_effect=httpx.ReadTimeout(""))
    with pytest.raises(ClientError, match="ReadTimeout"):
        await arr.unmonitor([1])
    assert write.call_count == 1


# Repairs.


def series(id, path):
    return item(id=id, title=f"Show {id}", path=path, file_count=3, record={"id": id})


async def test_a_title_is_repointed_to_the_one_folder_of_its_name_and_rescanned():
    arr = FakeSonarrClient(disk={"/TV/A/Alpha", "/Old/Beta", "/TV/B/Beta"})
    items = [series(1, "/TV/A/Alpha"), series(2, "/TV/C/Beta"), series(3, "/TV/B/Gamma")]
    repaired = await repair_invalid_paths(arr, items, [], dry_run=False)
    assert repaired == [
        InvalidPath("Show 2", "/TV/C/Beta", Outcome.REPOINTED, "/TV/B/Beta"),
        InvalidPath("Show 3", "/TV/B/Gamma", Outcome.NOWHERE),
    ]
    assert [p.unresolved for p in repaired] == [False, True]
    assert arr.saved == [({"id": 2, "path": "/TV/B/Beta"}, False)]
    assert arr.commanded == [("RescanSeries", {"seriesId": 2})]


async def test_a_title_under_a_missing_root_is_never_repointed_into_another():
    arr = FakeSonarrClient(disk={"/Gone/Alpha"})
    repaired = await repair_invalid_paths(arr, [series(1, "/Gone/Alpha")], ["/Gone"], dry_run=True)
    assert repaired == [InvalidPath("Show 1", "/Gone/Alpha", Outcome.NOWHERE)]
    assert arr.saved == [] and arr.commanded == []


def with_collections(*collections):
    return FakeRadarrClient(
        roots=[RootFolder("/New/Comedy/"), RootFolder("/Movies/A")],
        disk={"/New/Comedy", "/Movies/A", "/Unlisted/Kept"},
        collection_list=list(collections),
    )


async def test_a_collection_follows_its_movies_when_its_root_is_gone():
    arr = with_collections(
        Collection(1, "Specials", 10, "/Old/Comedy"),
        Collection(2, "Split", 20, "/Old/Comedy"),
        Collection(3, "Fine", 30, "/Movies/A/"),
        Collection(4, "On disk", 40, "/Unlisted/Kept"),
    )
    items = [
        item(path="/New/Comedy/One (2020)", collection_tmdb_id=10),
        item(path="/New/Comedy/Two (2021)", collection_tmdb_id=10),
        item(path="/New/Comedy/Three (2022)", collection_tmdb_id=20),
        item(path="/Movies/A/Four (2023)", collection_tmdb_id=20),
        item(path="/Movies/A/Five (2024)"),
    ]
    split = InvalidPath("Split", "/Old/Comedy", Outcome.SCATTERED)
    assert await repair_collection_roots(arr, items, dry_run=True) == [
        InvalidPath("Specials", "/Old/Comedy", Outcome.WOULD_REPOINT, "/New/Comedy"),
        split,
    ]
    assert arr.rerooted == []
    assert await repair_collection_roots(arr, items, dry_run=False) == [
        InvalidPath("Specials", "/Old/Comedy", Outcome.REPOINTED, "/New/Comedy"),
        split,
    ]
    assert arr.rerooted == [(1, "/New/Comedy")] and split.unresolved


async def test_a_repaired_collection_is_no_longer_reported_as_a_health_error():
    decide = make_decide(None)
    arr = with_collections(Collection(1, "Specials", 10, "/Old/Comedy"))
    arr.checks = [Health("error", "Missing root folder for collection", COLLECTION_ROOT_CHECK)]
    movie = {"id": 1, "title": "One", "path": "/New/Comedy/One", "collection": {"tmdbId": 10}}
    arr.records = [movie]
    assert (await run(Nightly(arr, None), decide, dry_run=True)).health_errors
    report = await run(Nightly(arr, None), decide, dry_run=False)
    assert report.health_errors == [] and report.failure is None
    assert report.invalid_paths[0].target == "/New/Comedy"
    arr.collection_list = []
    assert (await run(Nightly(arr, None), decide, dry_run=False)).health_errors


@respx.mock
async def test_a_collection_is_saved_whole_with_its_new_root():
    saved = {"id": 1, "title": "Specials", "monitored": False, "rootFolderPath": "/Old"}
    respx.get("http://arr.test/api/v3/collection/1").respond(json=saved)
    put = respx.put("http://arr.test/api/v3/collection/1").respond(202, json=saved)
    await RadarrClient("test", "http://arr.test", "key").put_collection_root(1, "/New")
    assert json.loads(put.calls.last.request.content) == {**saved, "rootFolderPath": "/New"}


# Requests.

ROOTS = {"/Meleys/Movies", "/Meleys/Family Movies", "/Vermithor/Documentaries"}
REQUESTS = "/Meleys/Movies/Requests"


def requested(genres):
    path = "/Meleys/Movies/Requests/Beast, The (2026)"
    return item(id=7, title="Beast", path=path, genres=genres, record={"id": 7, "path": path})


async def test_a_movie_with_one_fitting_kind_still_asks_and_a_stray_answer_falls_back():
    asked = []

    async def decide(_, options):
        asked.append(options)
        return "cartoon"

    arr = FakeRadarrClient(disk=set(ROOTS))
    organized = await organize_requests(
        arr, [requested(("Family",))], REQUESTS, decide, dry_run=True
    )
    assert asked == [["movie", "family"]]
    assert organized == Organized(
        moved=[
            "Beast: /Meleys/Movies/Requests/Beast, The (2026) to /Meleys/Movies/B/Beast, The (2026)"
        ]
    )
    assert arr.saved == []


async def test_the_model_picks_among_the_options_and_an_existing_target_is_held():
    async def decide(_, options):
        return "family"

    arr = FakeRadarrClient(disk={*ROOTS, "/Meleys/Family Movies/B/Beast, The (2026)"})
    organized = await organize_requests(
        arr, [requested(("Family",))], REQUESTS, decide, dry_run=False
    )
    assert organized == Organized(
        held=["Beast: /Meleys/Family Movies/B/Beast, The (2026) already exists, merge by hand"]
    )
    assert arr.saved == []


async def test_a_staged_title_moves_through_the_arr():
    async def decide(_, options):
        return None

    arr = FakeRadarrClient(disk=set(ROOTS))
    await organize_requests(arr, [requested(("Drama",))], REQUESTS, decide, dry_run=False)
    assert arr.saved == [
        ({"id": 7, "path": "/Meleys/Movies/B/Beast, The (2026)"}, True),
    ]


async def test_lidarr_files_nothing():
    async def decide(_, options):
        return None

    organized = await organize_requests(
        FakeLidarrClient(), [item()], "/Music/Requests", decide, dry_run=False
    )
    assert organized == Organized()


# Unmonitoring.


def movie(id, monitored, has_file):
    return item(id=id, title=str(id), monitored=monitored, file_count=int(has_file))


async def test_movies_with_a_file_are_unmonitored_and_missing_ones_stay_monitored():
    arr = FakeRadarrClient()
    items = [movie(1, True, True), movie(2, True, False), movie(3, False, True)]
    assert await untrack_downloaded(arr, items, dry_run=False) == Untracked(1)
    assert arr.unmonitored == [[1]]


async def test_a_dry_run_counts_but_sends_nothing():
    arr = FakeRadarrClient()
    assert await untrack_downloaded(arr, [movie(1, True, True)], dry_run=True) == Untracked(1)
    assert arr.unmonitored == []


async def test_a_series_is_unmonitored_through_its_downloaded_episodes_and_a_failure_skips_it():
    arr = FakeSonarrClient(
        kids={1: [Child(10, True, True), Child(11, True, False), Child(12, False, True)]}
    )
    shows = [series(1, "/TV/A/Alpha"), item(id=2, title="Empty", file_count=0)]
    assert await untrack_downloaded(arr, shows, dry_run=False) == Untracked(1)
    assert arr.unmonitored == [[10]]
    arr.down = True
    skipped = await untrack_downloaded(arr, shows, dry_run=False)
    assert skipped.count == 0 and skipped.skipped[0].startswith("Show 1: sonarr GET children/1")


@respx.mock
async def test_a_skipped_title_says_what_the_arr_said():
    said = "Sequence contains more than one matching element"
    body = json.dumps({"message": said, "description": "System..."}, indent=2)
    respx.get("http://arr.test/api/v1/album").respond(500, text=body)
    arr = LidarrClient("test", "http://arr.test", "key")
    untracked = await untrack_downloaded(arr, [item(title="Doja Cat", file_count=1)], dry_run=False)
    assert untracked.skipped == [f"Doja Cat: lidarr GET /api/v1/album failed (500): {said}"]


def test_an_episode_and_an_album_read_as_downloaded_by_their_own_counts():
    def read(raw):
        return parse(Child, raw, service="sonarr", path="/api/v3/episode")

    assert read({"id": 1, "monitored": True, "hasFile": True}) == Child(1, True, True)
    assert read({"id": 2, "statistics": {"trackFileCount": 3}}).downloaded
    assert not read({"id": 3, "hasFile": False}).downloaded


# The report.


def test_a_person_is_needed_for_a_failure_a_held_move_or_an_unfixable_path():
    fine = InstanceReport("radarr VERMITHOR", untracked=2, health_errors=["disk low"])
    assert not needs_attention([fine], SCANNING)
    held = InstanceReport("sonarr VERMITHOR", held=["Beast: busy"])
    unfixable = InstanceReport(
        "sonarr meleys", invalid_paths=[InvalidPath("Show", "/TV/S", Outcome.NOWHERE)]
    )
    assert needs_attention([fine, held], SCANNING) and needs_attention([unfixable], SCANNING)
    assert needs_attention([InstanceReport("lidarr vermithor", failure="refused")], SCANNING)
    assert needs_attention([fine], RescanReport(failure="RAVEN_SCAN_API_KEY not set"))


def test_the_plain_report_lists_every_instance():
    report = InstanceReport(
        "sonarr VERMITHOR",
        untracked=3,
        moved=["Beast: /a to /b"],
        invalid_paths=[InvalidPath("Show", "/TV/S", Outcome.REPOINTED, "/TV/T")],
    )
    assert plain_summary([report], RescanReport(), dry_run=True) == "\n".join(
        [
            "## Arr nightly (dry run)",
            "### sonarr VERMITHOR",
            "- Unmonitored 3 downloaded titles",
            "- Moved Beast: /a to /b",
            "- Path Show (/TV/S): repointed to the folder that exists /TV/T",
            "### Raven",
            "- Would fully rescan every library",
        ]
    )


# One instance's night.


async def test_a_night_repairs_files_and_unmonitors_and_a_failure_is_reported():
    async def decide(_, options):
        return None

    arr = FakeRadarrClient(
        host="vermithor",
        checks=[
            Health(type="error", message="Missing root folder: /Gone", source="RootFolderCheck"),
            Health(type="warning", message="Indexer slow", source="IndexerCheck"),
        ],
        records=[
            {"id": 1, "title": "Alpha", "path": "/Gone/Alpha", "hasFile": True, "monitored": True},
            {"id": 7, "title": "Beast", "path": f"{REQUESTS}/Beast (2026)", "genres": ["Drama"]},
        ],
        disk={*ROOTS, f"{REQUESTS}/Alpha"},
    )
    report = await run(Nightly(arr, REQUESTS), decide, dry_run=True)
    assert report == InstanceReport(
        "radarr VERMITHOR",
        untracked=1,
        health_errors=["Missing root folder: /Gone"],
        invalid_paths=[
            InvalidPath("Alpha", "/Gone/Alpha", Outcome.WOULD_REPOINT, f"{REQUESTS}/Alpha")
        ],
        moved=[f"Beast: {REQUESTS}/Beast (2026) to /Meleys/Movies/B/Beast (2026)"],
    )
    arr.down = True
    failed = await run(Nightly(arr, REQUESTS), decide, dry_run=True)
    assert failed.failure and "connection refused" in failed.failure


# Raven's rescan.


@respx.mock
async def test_raven_is_asked_with_its_key_to_scan_every_library():
    route = respx.post(RESCAN).respond(json={"libraries": 21})
    assert await rescan_libraries(RAVEN, dry_run=False) == SCANNING
    assert route.calls.last.request.headers["authorization"] == "Bearer key"
    assert "- Started a full rescan of 21 libraries" in plain_summary([], SCANNING, dry_run=False)


@respx.mock
async def test_a_dry_run_asks_raven_nothing():
    route = respx.post(RESCAN)
    assert await rescan_libraries(RAVEN, dry_run=True) == RescanReport()
    assert not route.called


@respx.mock
async def test_a_rescan_that_did_not_start_says_why_and_never_the_key():
    respx.post(RESCAN).respond(401, json={"message": "no"})
    refused = await rescan_libraries(RAVEN, dry_run=False)
    assert refused.failure and "401" in refused.failure and "Bearer" not in refused.failure
    unset = await rescan_libraries({"RAVEN_URL": "http://raven.test"}, dry_run=False)
    assert unset.failure == "RAVEN_SCAN_API_KEY not set"
