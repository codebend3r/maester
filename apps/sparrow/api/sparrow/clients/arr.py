"""Every Radarr, Sonarr and Lidarr through one client, driven by its kind's `Shape`.

Every instance is constructed with its host name so errors and audit rows can
say which stack was touched. Two sets of verbs share the client. A title's
own (`files`, `delete_file`, `search`, `find_id`, its `history`) serve the
request and repair tools, so code that works on a title's copy needn't know
which arr holds it. The library's (`titles`, `setup`, `recent_history`,
`move`) serve the admin's questions about an arr as a whole, the way its UI
shows it: every title with its path, size and state, the custom filters
saved in its list, root folders, tags, quality profiles, disks, health and
the queue. A move changes a title's path and lets the arr move its files, the
way the UI's editor does. Sonarr and Radarr add their kind's lookups.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from dataclasses import dataclass, field
from http import HTTPStatus
from typing import TYPE_CHECKING, Any, ClassVar, Protocol

import httpx
from pydantic import AliasChoices, Field, model_validator
from pydantic.dataclasses import dataclass as record

from sparrow.clients.arr_records import (
    ArrService,
    ArrTitle,
    CustomFilter,
    DiskSpace,
    HistoryEvent,
    HistoryRow,
    MediaFile,
    QueueItem,
    RootFolder,
    Setup,
)
from sparrow.clients.base import ClientError, Downable, HttpClient, parse
from sparrow.clients.wire import RECORD, Count, Text

if TYPE_CHECKING:
    from sparrow.clients.seerr import MediaDetails


@dataclass(frozen=True)
class Shape:
    """Where a kind of arr keeps its titles and how its routes name them."""

    api: str
    route: str  # movie, series or artist
    # What a library history read includes besides the events: the titles they're about.
    history_includes: tuple[str, ...]
    # Per-title history lives at /history/movie?movieId= or /history/series?seriesId=.
    history_scope: tuple[str, str]
    # What a queue read includes besides the downloads: the titles they're for.
    queue_includes: tuple[str, ...]
    # A title's files live at /moviefile?movieId= or /episodefile?seriesId=.
    file_scope: tuple[str, str]
    # The command that searches for a movie (by its id) or for episodes (by theirs).
    search_command: tuple[str, str]
    # The command that rescans one title's folder, and the body that names it.
    rescan: tuple[str, Callable[[int], dict[str, Any]]]
    # What a title is monitored through, a series' episodes or an artist's albums: where
    # they're listed (`/episode?seriesId=`), where they're unmonitored and the ids' key.
    # None for a movie, which is monitored as itself.
    children: Children | None


@dataclass(frozen=True)
class Children:
    route: str
    parent_key: str
    monitor: str
    ids_key: str


SHAPES: dict[ArrService, Shape] = {
    "radarr": Shape(
        api="/api/v3",
        route="movie",
        history_includes=("includeMovie",),
        history_scope=("movie", "movieId"),
        queue_includes=("includeUnknownMovieItems", "includeMovie"),
        file_scope=("moviefile", "movieId"),
        search_command=("MoviesSearch", "movieIds"),
        rescan=("RescanMovie", lambda id: {"movieIds": [id]}),
        children=None,
    ),
    "sonarr": Shape(
        api="/api/v3",
        route="series",
        history_includes=("includeSeries", "includeEpisode"),
        history_scope=("series", "seriesId"),
        queue_includes=("includeUnknownSeriesItems", "includeSeries", "includeEpisode"),
        file_scope=("episodefile", "seriesId"),
        search_command=("EpisodeSearch", "episodeIds"),
        rescan=("RescanSeries", lambda id: {"seriesId": id}),
        children=Children("episode", "seriesId", "episode/monitor", "episodeIds"),
    ),
    "lidarr": Shape(
        api="/api/v1",
        route="artist",
        history_includes=("includeArtist", "includeAlbum"),
        history_scope=("artist", "artistId"),
        queue_includes=("includeUnknownArtistItems", "includeArtist", "includeAlbum"),
        file_scope=("trackfile", "artistId"),
        search_command=("AlbumSearch", "albumIds"),
        rescan=("RescanArtist", lambda id: {"artistId": id}),
        children=Children("album", "artistId", "album/monitor", "albumIds"),
    ),
}


@record(frozen=True, config=RECORD)
class Page[T]:
    """One page of an arr's records, and how many there are in all."""

    records: tuple[T, ...] = ()
    total_records: Count = Field(0, validation_alias=AliasChoices("total_records", "totalRecords"))


@record(frozen=True, config=RECORD)
class Status:
    version: Text = ""


@record(frozen=True, config=RECORD)
class Health:
    """A health check's finding: "error", "warning"; which check found it; what it says."""

    type: str | None = None
    message: str | None = None
    source: str | None = None


@record(frozen=True, config=RECORD)
class Folder:
    path: Text = ""


@record(frozen=True, config=RECORD)
class Listing:
    """A folder's subfolders, as the arr sees its disk."""

    directories: tuple[Folder, ...] = ()


@record(frozen=True, config=RECORD)
class Child:
    """An episode or an album, and whether any of it is downloaded: an episode's file, an
    album's track files."""

    id: Count = 0
    monitored: bool = False
    downloaded: bool = False

    @model_validator(mode="before")
    @classmethod
    def _from_arr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        tracks = (data.get("statistics") or {}).get("trackFileCount") or 0
        return {**data, "downloaded": data.get("hasFile") is True or tracks > 0}


@record(frozen=True, config=RECORD)
class Command:
    """A command the arr has run or is running: a move, a rescan, a search."""

    name: Text = ""
    status: Text = ""
    body: dict[str, Any] = field(default_factory=dict)


@record(frozen=True, config=RECORD)
class Profile:
    id: int
    name: str


@record(frozen=True, config=RECORD)
class Tag:
    id: int
    label: str


# One read holds the whole queue: a download left off a page would look gone.
QUEUE_PAGE = 1000
# A library of thousands of titles is one large answer (Sonarr's series run to megabytes).
LIBRARY_TIMEOUT = 120.0
# What an arr answers (500) when it is asked while it writes: worth asking again.
LOCKED_MARKER = "database is locked"
LOCKED_BACKOFF_SECONDS = 2.0
# How long to leave an arr too busy to answer (a library refresh) before asking again.
DROPPED_BACKOFF_SECONDS = 15.0


class ArrLibrary(Protocol):
    """What every Radarr, Sonarr and Lidarr answers about itself as a whole."""

    service: ClassVar[ArrService]
    host: str
    base_url: str

    async def ping(self) -> None: ...
    async def titles(self) -> list[ArrTitle]: ...
    async def setup(self) -> Setup: ...
    async def recent_history(self, count: int) -> list[HistoryRow]: ...
    async def move(self, title_id: int, path: str) -> None: ...


class Arr(ArrLibrary, Protocol):
    """What every Sonarr and Radarr answers, by the title's id in it."""

    async def root_folders(self) -> list[RootFolder]: ...
    async def disk_space(self) -> list[DiskSpace]: ...
    async def queue(self) -> list[QueueItem]: ...
    async def history(self, media_id: int) -> list[HistoryEvent]: ...
    async def find_id(self, details: MediaDetails) -> int | None: ...
    async def files(self, media_id: int) -> list[MediaFile]: ...
    async def delete_file(self, file_id: int) -> None: ...
    async def search(self, ids: list[int]) -> int: ...
    async def mark_failed(self, history_id: int) -> None: ...
    async def remove_from_queue(self, queue_id: int, *, blocklist: bool = True) -> None: ...


def _is_locked(exc: ClientError) -> bool:
    return exc.status == HTTPStatus.INTERNAL_SERVER_ERROR and LOCKED_MARKER in exc.detail


def _is_dropped_read(exc: ClientError) -> bool:
    """A GET that timed out or lost its connection. A write may have landed, so never one."""
    return exc.method == "GET" and isinstance(exc.__cause__, httpx.TransportError)


def _moved(record: dict[str, Any], path: str) -> dict[str, Any]:
    """A title's record with a new path, under the root folder that holds it."""
    return record | {"path": path, "rootFolderPath": path.rstrip("/").rsplit("/", 1)[0]}


class ArrClient(HttpClient):
    """One arr of any kind; its kind's `Shape` says where each verb goes."""

    service: ClassVar[ArrService]

    def __init__(
        self,
        host: str,
        base_url: str,
        api_key: str,
        *,
        locked_retries: int = 0,
        dropped_retries: int = 0,
        **kwargs: Any,
    ):
        super().__init__(base_url, headers={"X-Api-Key": api_key}, **kwargs)
        self.host = host
        self.shape = SHAPES[self.service]
        self.health_path = self.api_path("system/status")  # checks the API key too
        # How often to ask again, a little later each time, while its database is locked.
        self.locked_retries = locked_retries
        # How often to ask again when a read gets no answer at all.
        self.dropped_retries = dropped_retries

    def api_path(self, route: str) -> str:
        return f"{self.shape.api}/{route}"

    async def request(self, method: str, path: str, **kwargs: Any) -> httpx.Response:
        locked = dropped = 0
        while True:
            try:
                return await super().request(method, path, **kwargs)
            except ClientError as exc:
                if _is_locked(exc) and locked < self.locked_retries:
                    locked += 1
                    wait = LOCKED_BACKOFF_SECONDS * locked
                elif _is_dropped_read(exc) and dropped < self.dropped_retries:
                    dropped += 1
                    wait = DROPPED_BACKOFF_SECONDS * dropped
                else:
                    raise
            await asyncio.sleep(wait)

    async def health(self) -> list[Health]:
        return await self.get_as(list[Health], self.api_path("health"))

    async def folders(self, parent: str) -> set[str]:
        """The folders in `parent`, as the arr's own view of its disk lists them."""
        params = {
            "path": parent,
            "includeFiles": "false",
            "allowFoldersWithoutTrailingSlashes": "true",
        }
        listing = await self.get_as(Listing, self.api_path("filesystem"), params=params)
        return {f.path.rstrip("/") for f in listing.directories}

    async def commands(self) -> list[Command]:
        return await self.get_as(list[Command], self.api_path("command"))

    async def rescan(self, title_id: int) -> int:
        """Rescan one title's folder; the command's id."""
        name, body = self.shape.rescan
        return await self.command(name, **body(title_id))

    async def children(self, title_id: int) -> list[Child]:
        """A series' episodes or an artist's albums; none for a movie."""
        children = self.shape.children
        if children is None:
            return []
        params = {children.parent_key: str(title_id)}
        return await self.get_as(list[Child], self.api_path(children.route), params=params)

    async def unmonitor(self, ids: list[int]) -> None:
        """Stop monitoring these movies, or these episodes or albums."""
        children = self.shape.children
        if children is None:
            body = {"movieIds": ids, "monitored": False}
            await self.put_json(self.api_path("movie/editor"), body)
            return
        await self.put_json(
            self.api_path(children.monitor), {children.ids_key: ids, "monitored": False}
        )

    async def put_title(self, record: dict[str, Any], *, move_files: bool) -> None:
        """Save a title's record; with `move_files` the arr moves its files to the record's
        path, without it the arr only takes the path as where its files already are."""
        route = self.api_path(f"{self.shape.route}/{record['id']}")
        params = {"moveFiles": "true" if move_files else "false"}
        await self.put_json(route, record, params=params, timeout=LIBRARY_TIMEOUT)

    async def root_folders(self) -> list[RootFolder]:
        return await self.get_as(list[RootFolder], self.api_path("rootfolder"))

    async def disk_space(self) -> list[DiskSpace]:
        return await self.get_as(list[DiskSpace], self.api_path("diskspace"))

    async def queue(self) -> list[QueueItem]:
        page = await self.get_as(
            Page[QueueItem],
            self.api_path("queue"),
            params={"pageSize": QUEUE_PAGE, **dict.fromkeys(self.shape.queue_includes, "true")},
        )
        return list(page.records)

    async def mark_failed(self, history_id: int) -> None:
        """Mark a grab failed, which blocklists the release so it is not re-grabbed."""
        await self.post_json(self.api_path(f"history/failed/{history_id}"))

    async def remove_from_queue(self, queue_id: int, *, blocklist: bool = True) -> None:
        """Remove a download from the client, blocklisting its release. The arr's own
        search for a replacement is skipped: the caller searches, so it happens once."""
        params = {
            "removeFromClient": "true",
            "blocklist": "true" if blocklist else "false",
            "skipRedownload": "true",
        }
        await self.delete(self.api_path(f"queue/{queue_id}"), params=params)

    async def command(self, name: str, **params: Any) -> int:
        result = await self.post_json(self.api_path("command"), {"name": name, **params})
        return int(result["id"])

    async def files(self, media_id: int) -> list[MediaFile]:
        """A title's files: a movie's one, or every episode file of a series."""
        route, key = self.shape.file_scope
        return await self.get_as(list[MediaFile], self.api_path(route), params={key: media_id})

    async def delete_file(self, file_id: int) -> None:
        await self.delete(self.api_path(f"{self.shape.file_scope[0]}/{file_id}"))

    async def search(self, ids: list[int]) -> int:
        """Search for these movies, or these episodes; the command's id."""
        name, key = self.shape.search_command
        return await self.command(name, **{key: ids})

    async def history(self, media_id: int) -> list[HistoryEvent]:
        """One title's download history, newest first."""
        scope, key = self.shape.history_scope
        rows = await self.get_as(
            list[HistoryEvent], self.api_path(f"history/{scope}"), params={key: media_id}
        )
        return sorted(rows, key=lambda e: e.date, reverse=True)

    async def _library[T](self, kind: type[T] | Any, route: str, **kwargs: Any) -> T:
        return await self.get_as(kind, self.api_path(route), timeout=LIBRARY_TIMEOUT, **kwargs)

    async def titles(self) -> list[ArrTitle]:
        route = self.api_path(self.shape.route)
        rows, profiles, tags = await asyncio.gather(
            self.get_json(route, timeout=LIBRARY_TIMEOUT), self._profiles(), self._tags()
        )
        context = {"service": self.service, "profiles": profiles, "tags": tags}
        return self.parse(list[ArrTitle], rows, route, context=context)

    async def _profiles(self) -> dict[int, str]:
        return {p.id: p.name for p in await self._library(list[Profile], "qualityprofile")}

    async def _tags(self) -> dict[int, str]:
        return {t.id: t.label for t in await self._library(list[Tag], "tag")}

    async def setup(self) -> Setup:
        status, roots, filters, tags, profiles, disks, health, queue = await asyncio.gather(
            self._library(Status, "system/status"),
            self._library(tuple[RootFolder, ...], "rootfolder"),
            self._library(tuple[CustomFilter, ...], "customfilter"),
            self._tags(),
            self._profiles(),
            self._library(tuple[DiskSpace, ...], "diskspace"),
            self.health(),
            self._library(Page[dict[str, Any]], "queue", params={"pageSize": 1}),
        )
        return Setup(
            version=status.version,
            root_folders=roots,
            filters=filters,
            tags=tuple(tags.values()),
            profiles=tuple(profiles.values()),
            disks=disks,
            health=tuple(f"{h.type}: {h.message}" for h in health),
            queued=queue.total_records,
        )

    async def recent_history(self, count: int) -> list[HistoryRow]:
        """The newest `count` events, newest first."""
        params = {
            "page": 1,
            "pageSize": count,
            "sortKey": "date",
            "sortDirection": "descending",
            **dict.fromkeys(self.shape.history_includes, "true"),
        }
        page = await self._library(Page[HistoryRow], "history", params=params)
        return list(page.records)

    async def move(self, title_id: int, path: str) -> None:
        """Give a title a new path; the arr moves its files there in the background."""
        record = await self.get_json(
            self.api_path(f"{self.shape.route}/{title_id}"), timeout=LIBRARY_TIMEOUT
        )
        await self.put_title(_moved(record, path), move_files=True)


class LidarrClient(ArrClient):
    """A Lidarr, asked only about its library: it holds no title a request reaches."""

    service = "lidarr"


def roomy(path: str) -> list[RootFolder]:
    """A fake arr's root folder has room unless a test says otherwise: 8 of 16 TB free."""
    return [RootFolder(path, 8_000_000_000_000, 16_000_000_000_000)]


@dataclass
class FakeArr(Downable):
    """Any arr over in-memory records, each write remembered so a test can see what was
    done. Its library's titles are records shaped like its API's, so saved filters read
    them as for real. Sonarr's and Radarr's fakes add their kind's lookups."""

    service: ClassVar[ArrService]

    host: str = "fake"
    base_url: str = ""
    roots: list[RootFolder] = field(default_factory=list)
    disks: list[DiskSpace] = field(default_factory=list)
    queue_items: list[QueueItem] = field(default_factory=list)
    # Download history per movie or series id, newest first.
    events: dict[int, list[HistoryEvent]] = field(default_factory=dict)
    file_list: list[MediaFile] = field(default_factory=list)
    failed: list[int] = field(default_factory=list)
    removed: list[int] = field(default_factory=list)  # queue ids, blocklisted
    searched: list[list[int]] = field(default_factory=list)
    deleted: list[int] = field(default_factory=list)
    # The library: its records as the API gives them, saved filters, recent events.
    records: list[dict[str, Any]] = field(default_factory=list)
    filters: list[CustomFilter] = field(default_factory=list)
    recent: list[HistoryRow] = field(default_factory=list)
    checks: list[Health] = field(default_factory=list)
    queued: int = 0
    moved: list[tuple[int, str]] = field(default_factory=list)  # (title id, new path)
    # The arr's disk, as folders; the commands it runs; its titles' episodes or albums.
    disk: set[str] = field(default_factory=set)
    running: list[Command] = field(default_factory=list)
    kids: dict[int, list[Child]] = field(default_factory=dict)
    # What was written: saved records with whether files moved, commands sent, unmonitored ids.
    saved: list[tuple[dict[str, Any], bool]] = field(default_factory=list)
    commanded: list[tuple[str, dict[str, Any]]] = field(default_factory=list)
    unmonitored: list[list[int]] = field(default_factory=list)

    async def root_folders(self) -> list[RootFolder]:
        self.refuse_if_down("/api/v3/rootfolder")
        return list(self.roots)

    async def disk_space(self) -> list[DiskSpace]:
        self.refuse_if_down("/api/v3/diskspace")
        return list(self.disks)

    async def queue(self) -> list[QueueItem]:
        self.refuse_if_down("/api/v3/queue")
        return list(self.queue_items)

    async def remove_from_queue(self, queue_id: int, *, blocklist: bool = True) -> None:
        self.refuse_if_down(f"/api/v3/queue/{queue_id}")
        gone = next(q for q in self.queue_items if q.id == queue_id)
        self.removed.append(queue_id)
        # A download goes with every record of it (a season pack is one per episode).
        self.queue_items = [q for q in self.queue_items if q.download_id != gone.download_id]

    async def history(self, media_id: int) -> list[HistoryEvent]:
        return list(self.events.get(media_id, []))

    async def files(self, media_id: int) -> list[MediaFile]:
        return [f for f in self.file_list if f.media_id == media_id]

    async def delete_file(self, file_id: int) -> None:
        self.deleted.append(file_id)
        self.file_list = [f for f in self.file_list if f.id != file_id]

    async def search(self, ids: list[int]) -> int:
        self.searched.append(list(ids))
        return len(self.searched)

    async def mark_failed(self, history_id: int) -> None:
        self.failed.append(history_id)

    async def titles(self) -> list[ArrTitle]:
        self.refuse_if_down(SHAPES[self.service].route)
        context = {"service": self.service}
        return parse(list[ArrTitle], self.records, service=self.service, path="", context=context)

    async def setup(self) -> Setup:
        self.refuse_if_down("system/status")
        return Setup(
            "fake",
            tuple(self.roots),
            tuple(self.filters),
            (),
            (),
            tuple(self.disks),
            tuple(f"{h.type}: {h.message}" for h in self.checks),
            self.queued,
        )

    async def recent_history(self, count: int) -> list[HistoryRow]:
        self.refuse_if_down("history")
        return self.recent[:count]

    async def move(self, title_id: int, path: str) -> None:
        self.refuse_if_down(f"{SHAPES[self.service].route}/{title_id}")
        self.moved.append((title_id, path))
        self.records = [_moved(r, path) if r["id"] == title_id else r for r in self.records]

    async def health(self) -> list[Health]:
        self.refuse_if_down("health")
        return list(self.checks)

    async def folders(self, parent: str) -> set[str]:
        return {f for f in self.disk if f.rsplit("/", 1)[0] == parent}

    async def commands(self) -> list[Command]:
        return list(self.running)

    async def command(self, name: str, **params: Any) -> int:
        self.commanded.append((name, params))
        return len(self.commanded)

    async def rescan(self, title_id: int) -> int:
        name, body = SHAPES[self.service].rescan
        return await self.command(name, **body(title_id))

    async def children(self, title_id: int) -> list[Child]:
        self.refuse_if_down(f"children/{title_id}")
        return list(self.kids.get(title_id, []))

    async def unmonitor(self, ids: list[int]) -> None:
        self.unmonitored.append(list(ids))

    async def put_title(self, record: dict[str, Any], *, move_files: bool) -> None:
        self.saved.append((record, move_files))


@dataclass
class FakeLidarrClient(FakeArr):
    service: ClassVar[ArrService] = "lidarr"
