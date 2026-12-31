"""An end to end run, as its page draws it: its suites, and the single tests of each."""

import json
import re
from pathlib import Path
from typing import Any

from checkouts import Suite, suites
from folders import put
from following import Follower, RunView, Shelved
from kinds import E2E
from logs import SECOND_TRY, born, failure, nx_of, step_of, text_of
from runs import results, suite_logs
from suite_tests import SuiteTests

LANES = {
    "web": "Web and Mac",
    "apple": "iPhone, iPad and Apple TV",
    "android": "Android",
    "windows": "Windows",
}
# What a suite's name says it runs on, first match wins; anything else is a browser.
DEVICES = {
    "iPad": "tablet",
    "iPhone": "phone",
    "phones": "phone",
    "TV": "tv",
    "Mac": "laptop",
    "Windows": "laptop",
}
PRODUCTS = {"Wren": "wren", "maester": "maester"}
HEADING = re.compile(r"^=== (\d+)\. (.+) \(bun run (\S+)\), try", re.M)
TESTS = E2E.folder / "tests.json"


def named(title: str, words: dict[str, str], other: str) -> str:
    return next((name for word, name in words.items() if word in title), other)


def e2e_device(title: str) -> str:
    return named(title, DEVICES, "browser")


def lane_of(title: str) -> str:
    if "Android" in title:
        return "android"
    return "apple" if e2e_device(title) in ("phone", "tablet", "tv") else "web"


class Kept:
    """What single tests did in suites that are over, since Nx's log often leaves that out. They
    outlive the page's updater, for the run it followed last."""

    def __init__(self) -> None:
        self.held = json.loads(TESTS.read_text()) if TESTS.exists() else {}

    def __contains__(self, log: Path) -> bool:
        return self.key(log) in self.held

    def key(self, log: Path) -> str:
        return f"{log.parent.name}/{log.name}"

    def of(self, log: Path) -> list[dict[str, Any]]:
        return self.held[self.key(log)]

    def keep(self, log: Path, tests: list[dict[str, Any]]) -> None:
        same = {key: one for key, one in self.held.items() if key.startswith(f"{log.parent.name}/")}
        self.held = {**same, self.key(log): tests}
        put(TESTS, json.dumps(self.held, ensure_ascii=False))


class SuitesView(RunView):
    """A run's suites, in the checkout they test."""

    def __init__(self, folder: Path | None, taken: list[Suite], root: Path, kept: Kept | None):
        super().__init__(folder, taken)
        self.root, self.kept = root, kept
        self.watched: dict[Path, SuiteTests] = {}

    def tests(
        self, script: str, log: Path, *, state: str | None, is_live: bool
    ) -> list[dict[str, Any]]:
        """The suite's single tests; once it is over, as they were last seen."""
        if self.kept and log in self.kept:
            return self.kept.of(log)
        watched = self.watched.setdefault(log, SuiteTests(script, log, self.root))
        try:
            held = watched.tests(is_live)
        # The run matters more than this detail: the page goes on without it.
        except Exception as wrong:
            print(f"No single tests for {script}: {wrong!r}", flush=True)
            return []
        if state and state != "failed":
            held = [
                one if one["state"] == "skipped" else {**one, "state": "passed"} for one in held
            ]
        if state and self.kept:
            self.kept.keep(log, held)
        return held

    def card(self, suite: Suite) -> Shelved:
        return LANES.get(suite.lane, suite.lane), {
            "id": suite.script,
            "title": suite.title,
            "device": e2e_device(suite.title),
            "product": named(suite.title, PRODUCTS, "raven"),
        }

    def item(self, suite: Suite, *, is_live: bool, halted: str | None) -> dict[str, Any]:
        ended = results(self.folder).get(suite.title) if self.folder else None
        if ended:
            nx = nx_of(ended.log, is_over=True)
            return {
                "state": ended.state,
                "minutes": ended.took,
                "nx": nx,
                "restored": nx["result"] == "hit",
                "tests": self.tests(suite.script, ended.log, state=ended.state, is_live=False),
                **({} if ended.state == "passed" else failure(ended.log)),
            }
        # By script, not by number: the order can change while a run goes on.
        name = f"{suite.script.replace(':', '-')}.log"
        logs = suite_logs(self.folder) if self.folder else []
        log = next((log for log in logs if log.name[3:] == name), None)
        nx = nx_of(log, is_over=False)
        if not log:
            return {"state": "waiting", "nx": nx}
        return {
            "state": "running" if is_live else halted or "stopped",
            "nx": nx,
            "started": born(log),
            "step": step_of(log),
            "again": SECOND_TRY in text_of(log),
            "tests": self.tests(suite.script, log, state=None, is_live=is_live),
        }


def suite_of(log: Path) -> Suite | None:
    """The suite as it was then, from its log's own heading: names and numbers have changed since."""
    found = HEADING.search(log.read_text(errors="replace")[:500])
    return Suite(found[1], found[2], found[3], lane_of(found[2])) if found else None


class E2eRuns(Follower):
    kind = E2E

    def __init__(self) -> None:
        self.kept = Kept()
        super().__init__()

    def view_of(self, root: Path, flags: list[str]) -> RunView:
        return SuitesView(None, suites(root, *flags), root, self.kept)

    def old_view(self, folder: Path) -> RunView | None:
        taken = [suite for suite in map(suite_of, suite_logs(folder)) if suite]
        return SuitesView(folder, taken, Path.cwd(), None) if taken else None
