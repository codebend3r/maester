"""The single tests of a Playwright suite, by the live reporter or by the files it leaves.

Without the reporter it reads the traces, one a test, named by the test's id, in a folder a worker.
"""

import contextlib
import json
import re
import subprocess
import tempfile
import time
from collections.abc import Iterable, Iterator
from pathlib import Path
from typing import Any

from kinds import E2E
from logs import born

Test = dict[str, Any]

REPORTS = E2E.folder / "playwright"
TRACE = re.compile(r"^([0-9a-f]{20}-[0-9a-f]{20})")
# What Playwright writes between a test's file, its groups and its name.
ARROW = " \u203a "
LISTED = re.compile(
    r"^\s*(✓|✘|ok|x|-)\s+\d+\s+(?:\[\S+\] \u203a )?(\S+?):\d+:\d+ \u203a (.+?)(?: \(([\d.]+)(ms|s|m)\))?$"
)
UNITS = {"ms": 0.001, "s": 1, "m": 60}


MARKS = {"✓": "passed", "ok": "passed", "-": "skipped"}
LIST = ("./node_modules/.bin/playwright", "test", "--list", "--reporter=json")


def cut_short(test: Test) -> Test:
    """A test that was still running when its suite ended."""
    return {**test, "state": "ended"} if test["state"] == "running" else test


def group_of(test: Test) -> str:
    return ARROW.join(test["path"][:-1]) or Path(test["file"]).name


def planned(suite: dict[str, Any], path: tuple[str, ...] = ()) -> Iterator[Test]:
    """Every test of a suite Playwright lists, with the titles above it."""
    for spec in suite.get("specs", []):
        yield {"id": spec["id"], "file": suite["file"], "path": [*path, spec["title"]]}
    for inner in suite.get("suites", []):
        yield from planned(inner, (*path, inner["title"]))


def exact(text: str) -> dict[tuple[str, str], Test]:
    """What the suite's own log says of each test, by its file and its titles."""
    found = {}
    for match in filter(None, map(LISTED.match, text.splitlines())):
        mark, file, title, took, unit = match.groups()
        time_of = {"seconds": float(took) * UNITS[unit]} if took else {}
        found[(Path(file).name, title)] = {"state": MARKS.get(mark, "failed"), **time_of}
    return found


def births(files: Iterable[Path]) -> Iterator[tuple[Path, float]]:
    """When each file was made, without those Playwright has cleared away since."""
    for file in files:
        with contextlib.suppress(OSError):
            yield file, born(file)


def told_by(report: Path, folder: Path) -> list[Test] | None:
    """The tests a report tells of, or None when it is another suite's."""
    # The last line may be half written.
    whole = [row for row in report.read_text().splitlines(keepends=True) if row.endswith("\n")]
    first, *rest = [json.loads(row) for row in whole] or [None]
    if not first or Path(first["cwd"]).resolve() != folder.resolve():
        return None
    told: dict[str, Test] = {}
    for row in rest:
        told[row["id"]] = {**told.get(row["id"], {}), **row}
    return [
        {
            "name": test["path"][-1],
            "group": group_of(test),
            "state": "waiting",
            **{key: fact for key, fact in told.get(test["id"], {}).items() if key != "id"},
        }
        for test in first["tests"]
    ]


class PlaywrightTests:
    def __init__(self, folder: Path, log: Path):
        self.folder, self.log = folder, log
        self.results = folder / "test-results"
        self.plan: list[Test] = []
        self.asked = 0.0
        self.begin(born(log))

    def begin(self, since: float) -> None:
        """Forgets what the last try did."""
        self.since = since
        # When each test began, and the worker it ran in.
        self.seen: dict[str, tuple[float, str]] = {}

    def tests(self, text: str, *, is_live: bool) -> list[Test]:
        found = self.reported(is_live=is_live)
        if found is None:
            found = self.traced(text, is_live=is_live)
        return found if is_live else [cut_short(test) for test in found]

    def reported(self, *, is_live: bool) -> list[Test] | None:
        """What playwrightReporter.ts wrote, when the run was started with it: exact, and live."""
        until = (time.time() if is_live else self.log.stat().st_mtime) + 1
        for report in sorted(REPORTS.glob("*.jsonl"), reverse=True):
            if self.since <= born(report) <= until:
                told = told_by(report, self.folder)
                if told is not None:
                    return told
        return None

    def traced(self, text: str, *, is_live: bool) -> list[Test]:
        """What the suite's log says, and its traces until it has one."""
        self.ask_for_plan()
        if is_live:
            self.look()
        final, live = exact(text), self.live()
        newest = max((n for n, test in enumerate(self.plan) if test["id"] in live), default=-1)

        def known(n: int, test: Test) -> Test:
            # One that a later test has passed by was skipped, which leaves no trace.
            passed_by = {"state": "skipped"} if is_live and n < newest else {}
            at = (Path(test["file"]).name, ARROW.join(test["path"]))
            return final.get(at) or live.get(test["id"]) or passed_by

        return [
            {
                "name": test["path"][-1],
                "group": group_of(test),
                "state": "waiting",
                **known(n, test),
            }
            for n, test in enumerate(self.plan)
        ]

    def ask_for_plan(self) -> None:
        if self.plan or time.time() - self.asked < 20:
            return
        self.asked = time.time()
        # An output folder of its own: the running suite's results are never touched.
        with tempfile.TemporaryDirectory() as aside:
            listed = subprocess.run(
                [*LIST, f"--output={aside}"], cwd=self.folder, capture_output=True, text=True
            ).stdout
        with contextlib.suppress(ValueError):
            suites = json.loads(listed)["suites"]
            self.plan = [test for suite in suites for test in planned(suite)]

    def look(self) -> None:
        """Notes each test's first trace, which Playwright moves once the test ends."""
        for trace, start in births(self.results.glob(".playwright-artifacts-*/traces/*")):
            match = TRACE.match(trace.name)
            if match and start >= self.since:
                seen = (start, trace.parent.parent.name)
                self.seen[match[1]] = min(seen, self.seen.get(match[1], seen))

    def live(self) -> dict[str, Test]:
        """Each test seen so far. It ended when its worker took the next, and failed when it left
        what Playwright keeps of a failure."""
        kept = [*self.results.glob("*/trace.zip"), *self.results.glob("*/error-context.md")]
        broken = [moment for _, moment in births(kept)]

        def state(start: float, worker: str) -> Test:
            later = [at for at, other in self.seen.values() if other == worker and at > start]
            after = min(later, default=None)
            until = (after or time.time()) + 1
            failed = next((moment for moment in broken if start <= moment <= until), None)
            end = after or failed
            if not end:
                return {"state": "running", "started": start}
            return {
                "state": "failed" if failed else "passed",
                "started": start,
                "seconds": end - start,
            }

        return {test: state(*seen) for test, seen in self.seen.items()}
