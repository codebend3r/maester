"""The line of runs of one kind: one file a place, which its own process and the page both write.

The suites share ports, simulators and emulators, and the builds all of this Mac's cores, so two
checkouts never run either at once.
"""

import contextlib
import fcntl
import json
from collections.abc import Iterator
from typing import Any

from folders import put, start, tool
from kinds import Kind
from processes import Process, folder_of, processes
from runs import current_run

# What a place in the line is doing, and what the page wants of it.
WAITING, RUNNING, STOPPING = "waiting", "running", "stopping"
RUN, HOLD, YIELD, CANCEL = "run", "hold", "yield", "cancel"
# The id the page gives a run started outside the line, which has no place in it.
PLAIN = "plain"
# Tells a run it has had its turn, for a script that joins the line by itself (run.sh).
TURN = "LIVE_PAGES_TURN"
# The place the page already took for a process it starts.
PLACE = "LIVE_PAGES_PLACE"

Place = dict[str, Any]


def under_way(places: list[Place]) -> Place | None:
    return next((one for one in places if one["state"] != WAITING), None)


class Line:
    def __init__(self, kind: Kind):
        self.kind, self.folder = kind, kind.folder / "queue"

    @contextlib.contextmanager
    def alone(self) -> Iterator[None]:
        """One process at a time takes a place or a turn, so two never both think they are first."""
        self.folder.mkdir(parents=True, exist_ok=True)
        with (self.folder / "lock").open("w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            yield

    def read(self, name: str) -> Place:
        return {**json.loads((self.folder / f"{name}.json").read_text()), "id": name}

    def write(self, name: str, place: Place) -> None:
        put(self.folder / f"{name}.json", json.dumps(place))

    def change(self, name: str, **fields: Any) -> None:
        """Changes a place. Its own process reads what is wanted of it within a second or two."""
        self.write(name, {**self.read(name), **fields})

    def leave(self, name: str) -> None:
        (self.folder / f"{name}.json").unlink(missing_ok=True)

    def places(self, rows: list[Process] | None = None) -> list[Place]:
        """The runs asked for, in the order they will run; one whose process is gone has left."""
        alive = {row.pid for row in rows or processes() if self.kind.queue in row.args}
        found = []
        for ticket in self.folder.glob("*.json"):
            # A place can leave, or be half made, between the listing and the reading.
            with contextlib.suppress(OSError, ValueError):
                found.append(self.read(ticket.stem))
        return sorted((one for one in found if one["pid"] in alive), key=lambda one: one["order"])

    def current(self, places: list[Place]) -> Place | None:
        """The run going on, one started outside the line included."""
        if place := under_way(places):
            return place
        run = current_run(self.kind)
        if not run:
            return None
        return {
            "id": PLAIN,
            "pid": run.pid,
            "root": folder_of(run.pid),
            "flags": run.flags,
            "order": 0,
            "state": RUNNING,
            "wanted": RUN,
        }

    def join(self, root: str, flags: list[str], **place: Any) -> None:
        """Takes a place for a checkout from the page, in a process of its own."""
        script = tool(self.kind.queue, root)
        log = self.kind.folder / "queue.log"
        start(script, *flags, cwd=root, log=log, **{PLACE: json.dumps(place)})
