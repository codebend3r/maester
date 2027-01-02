"""The live pages: what they read, where they keep it, and the line of end to end runs."""

import json
import os
import re
import subprocess
from pathlib import Path
from types import SimpleNamespace

import builds
import folders
import kinds
import line
import logs
import page
import playwright_tests
import pytest
import runs
from processes import Process

import e2e

ROOT = Path(__file__).resolve().parents[2]
BUILDS = ROOT / ".claude/skills/run-ci-builds/run.sh"


def test_the_page_holds_its_fonts_and_icons():
    drawn = page.build()
    assert drawn.count("data:font/woff2;base64,") == 3


def test_the_page_knows_every_build_of_the_skill_in_its_order():
    listed = re.search(r"^BUILDS=\((.+?)^\)", BUILDS.read_text(), re.M | re.S)
    assert listed
    names = [name.split()[0] for name in re.findall(r"'(.+?)'", listed[1])]
    assert [name for name, *_ in builds.APPS] == names


def test_a_run_of_the_builds_is_drawn_from_what_its_script_leaves(tmp_path: Path):
    for name in ("install", "raven-web", "ci-raven-ios", "ci-raven-tvos"):
        (tmp_path / f"{name}.log").write_text("Linking the app\n")
    (tmp_path / "results").write_text(
        f"1|raven:web|passed|2|{tmp_path}/raven-web.log|hit\n"
        f"2|ci:raven:ios|failed|95|{tmp_path}/ci-raven-ios.log|miss\n"
    )
    view = builds.BuildsView(tmp_path, [app for app in builds.APPS if app.shelf == "Raven"])
    drawn = view.read(is_live=True)
    states = {one["id"]: one["state"] for one in drawn["shelves"][0]["items"]}
    assert states["raven:web"] == "passed"
    assert states["ci:raven:ios"] == "failed"
    assert states["ci:raven:tvos"] == "running"
    assert states["ci:raven:mac"] == "waiting"
    assert drawn["prep"] is None


def test_the_build_script_says_how_each_build_went():
    # Number, name, state, seconds, log and cache, as `runs.results` reads them.
    assert (
        'echo "${#rows[@]}|$name|$state|$took|$log|$cache" >> "$RESULTS_FILE"' in BUILDS.read_text()
    )


@pytest.mark.parametrize(
    ("title", "device"),
    [
        ("Raven player on iPad", "tablet"),
        ("Wren on iPhone", "phone"),
        ("Raven on Android phones", "phone"),
        ("Raven on Android TV", "tv"),
        ("Raven for Mac", "laptop"),
        ("Raven web", "browser"),
    ],
)
def test_a_suite_is_drawn_on_its_device(title: str, device: str):
    assert e2e.e2e_device(title) == device


def test_a_playwright_result_is_read_with_its_group_and_time():
    printed = "  ✓  3 [chrome] \u203a home.e2e.ts:12:3 \u203a Home \u203a opens a film (1.5s)"
    found = playwright_tests.LISTED.match(printed)
    assert found
    assert found.groups() == ("✓", "home.e2e.ts", "Home \u203a opens a film", "1.5", "s")


def test_a_checkout_runs_its_own_copy_and_an_older_branch_ours(tmp_path: Path):
    assert folders.tool("e2e_queue.py", tmp_path) == folders.HERE / "e2e_queue.py"
    own = tmp_path / "scripts/live_pages/e2e_queue.py"
    own.parent.mkdir(parents=True)
    own.touch()
    assert folders.tool("e2e_queue.py", tmp_path) == own


@pytest.mark.parametrize("kind", kinds.KINDS.values(), ids=kinds.KINDS)
def test_the_line_keeps_its_order_and_drops_a_run_whose_process_is_gone(
    tmp_path: Path, kind: kinds.Kind
):
    queue = line.Line(kind)
    queue.folder = tmp_path
    alive, gone = os.getpid(), 999_999
    places = {"late": (alive, 3), "gone": (gone, 2), "early": (alive, 1)}
    for name, (pid, order) in places.items():
        (tmp_path / f"{name}.json").write_text(json.dumps({"pid": pid, "order": order}))
    rows = [Process(alive, 1, "", f"python3 scripts/live_pages/{kind.queue}")]
    assert [place["id"] for place in queue.places(rows)] == ["early", "late"]


@pytest.mark.parametrize(
    ("kind", "args", "flags"),
    [
        (kinds.E2E, "bash scripts/run_all_e2e.sh --only 1,2", "--only 1,2"),
        (kinds.BUILDS, "bash .claude/skills/run-ci-builds/run.sh raven:web", "raven:web"),
        (kinds.BUILDS, "bash scripts/run_all_e2e.sh", None),
    ],
)
def test_a_run_started_outside_the_line_is_known(kind: kinds.Kind, args: str, flags: str | None):
    found = kind.running.match(args)
    assert (found["flags"].strip() if found else None) == flags


def test_a_file_was_made_when_last_written_where_the_system_does_not_say(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(Path, "stat", lambda _: SimpleNamespace(st_mtime=7.0))
    assert logs.born(tmp_path) == 7.0
    monkeypatch.setattr(Path, "stat", lambda _: SimpleNamespace(st_mtime=7.0, st_birthtime=3.0))
    assert logs.born(tmp_path) == 3.0


def test_two_runs_begun_together_each_find_their_own_folder(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(runs.tempfile, "gettempdir", lambda: str(tmp_path))
    for name, pid in (("ci-builds.one", 11), ("ci-builds.two", 22)):
        (tmp_path / name).mkdir()
        (tmp_path / name / "pid").write_text(f"{pid}\n")
    found = {pid: runs.folder_since(kinds.BUILDS, 0, pid) for pid in (11, 22, 33)}
    assert {pid: folder and folder.name for pid, folder in found.items()} == {
        11: "ci-builds.one",
        22: "ci-builds.two",
        33: None,
    }


# The page shows nothing of a run its own check refuses, so that check reads what Python writes.
CHECK = """
import { isRun } from './model.ts'
console.log(JSON.stringify(JSON.parse(await Bun.stdin.text()).map(isRun)))
"""


def test_the_page_takes_a_run_of_each_kind_at_every_point(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    for name in ("install", "raven-web"):
        (tmp_path / f"{name}.log").write_text("Linking the app\n")
    (tmp_path / "01-raven-e2e.log").write_text("=== 1. Raven web (bun run raven:e2e), try 1 ===\n")
    monkeypatch.setattr(e2e.SuitesView, "tests", lambda *_, **__: [])
    suite = e2e.Suite("1", "Raven web", "raven:e2e", "web")
    views = {
        "builds": lambda folder: builds.BuildsView(folder, builds.APPS),
        "e2e": lambda folder: e2e.SuitesView(folder, [suite], tmp_path, None),
    }
    drawn = [
        {"kind": kind, "written": 1, **one}
        for kind, view in views.items()
        for one in (
            view(None).read(is_live=False),
            view(tmp_path).read(is_live=True),
            view(tmp_path).past(),
        )
    ]
    said = subprocess.run(
        ["bun", "-e", CHECK],
        cwd=Path(page.__file__).parent / "web",
        input=json.dumps(drawn),
        capture_output=True,
        text=True,
        check=True,
    )
    assert json.loads(said.stdout) == [True] * len(drawn)
