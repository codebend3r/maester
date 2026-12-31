"""What a page's buttons do. Each says back what was wrong, or nothing when it is done."""

from collections.abc import Callable
from typing import Any, NamedTuple

from builds import APPS
from checkouts import checkouts, suites
from kinds import BUILDS, E2E, Kind
from line import CANCEL, HOLD, PLAIN, RUN, WAITING, YIELD, Line, Place

OVER = "That run is already over."
WANTED = {"pause": HOLD, "resume": RUN, "cancel": CANCEL}
MOVES = {"up": -1, "down": 1}


def suites_only(root: str, scripts: list[str]) -> list[str]:
    """The flags for these suites, by number, which can differ between branches."""
    numbers = [suite.number for suite in suites(root) if suite.script in scripts]
    return ["--only", ",".join(numbers)] if numbers else []


class Offer(NamedTuple):
    """What a run can be made of, as a title and a script, and the flags that pick some of it."""

    listed: Callable[[str], list[tuple[str, str]]]
    flags: Callable[[str, list[str]], list[str]]


OFFERS = {
    E2E: Offer(lambda root: [(suite.title, suite.script) for suite in suites(root)], suites_only),
    BUILDS: Offer(
        lambda _: [(app.title, app.name) for app in APPS],
        lambda _, names: [app.name for app in APPS if app.name in names],
    ),
}


class Controls:
    """The buttons of one kind's page."""

    def __init__(self, kind: Kind):
        self.kind, self.line = kind, Line(kind)

    def ask(self, place: Place, wanted: str, **fields: Any) -> None:
        if place["id"] != PLAIN:
            self.line.change(place["id"], wanted=wanted, **fields)
            return
        # Nothing can be told to a run with no place, so a new process takes one for it and ends it.
        order = fields.get("order", place["order"])
        after = RUN if wanted == YIELD else wanted
        taken = {"take": place["pid"], "wanted": after, "order": order}
        self.line.join(place["root"], place["flags"], **taken)

    def run_now(self, place: Place, places: list[Place], current: Place | None) -> None:
        first = places[0]["order"]
        self.ask(place, RUN, order=first - 2)
        if current:
            self.ask(current, YIELD, order=first - 1)

    def move(self, place: Place, places: list[Place], by: int) -> None:
        """Trades places with the run before or after it."""
        waiting = [one for one in places if one["state"] == WAITING]
        at = waiting.index(place) + by
        if 0 <= at < len(waiting):
            other = waiting[at]
            self.line.change(place["id"], order=other["order"])
            self.line.change(other["id"], order=place["order"])

    def choices(self, home: str | None) -> dict[str, Any]:
        """What a run can be started of: every checkout that can run it, and all it can run."""
        if not home:
            return {"checkouts": [], "suites": []}
        listed = [
            {"title": title, "script": script} for title, script in OFFERS[self.kind].listed(home)
        ]
        return {"checkouts": checkouts(home, self.kind.needs), "suites": listed}

    def add(self, root: str, scripts: list[str], home: str) -> str | None:
        """Puts a run of a checkout at the end of the line: all of it, or what these scripts are."""
        if root not in [one["root"] for one in checkouts(home, self.kind.needs)]:
            return "That checkout is gone."
        flags = OFFERS[self.kind].flags(root, scripts) if scripts else []
        if scripts and not flags:
            return "That branch has none of those."
        self.line.join(root, flags)
        return None

    def act(self, asked: dict[str, Any], home: str) -> str | None:
        action = asked.get("action")
        if action == "add":
            return self.add(asked.get("root", ""), asked.get("scripts") or [], home)
        with self.line.alone():
            places = self.line.places()
            current = self.line.current(places)
            known = [*places, *([current] if current else [])]
            place = next((one for one in known if one["id"] == asked.get("id")), None)
            if not place:
                return OVER
            is_waiting = place["state"] == WAITING
            if action in WANTED:
                self.ask(place, WANTED[action])
            elif action == "now" and is_waiting:
                self.run_now(place, places, current)
            elif action in MOVES and is_waiting:
                self.move(place, places, MOVES[action])
            else:
                return "Nothing to do."
        return None
