"""One process's wait in the line of its kind, and its run once its turn has come.

It says what it waits for and exits as its run did. Stopping it leaves the line. The live page starts
by itself, shows the run and the line behind it, and can pause, cancel and reorder them: it writes
what it wants into a place's file, and the process that holds the place does it.
"""

import contextlib
import json
import os
import signal
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from checkouts import checkout
from folders import HERE, start
from kinds import Kind
from line import (
    CANCEL,
    HOLD,
    PLACE,
    RUN,
    RUNNING,
    STOPPING,
    TURN,
    WAITING,
    YIELD,
    Line,
    under_way,
)
from processes import folder_of, processes, tree
from runs import current_run
from stopping import end_run, stop

# What the page calls a run it ended, and the exit code of one that was canceled.
PAUSED, CANCELED = "paused", "canceled"
CANCELED_CODE = 130


def named(where: dict[str, Any]) -> str:
    return f"{where['branch'] or where['sha']} in {where['path']}"


class Turn:
    """This process's place in the line, and its run once its turn has come."""

    def __init__(self, kind: Kind, root: str, flags: list[str], env: dict[str, str]):
        self.kind, self.line = kind, Line(kind)
        self.root, self.flags, self.env = root, flags, env
        self.name = f"{time.time_ns()}-{os.getpid()}"
        self.run: subprocess.Popen[bytes] | None = None
        self.said: tuple[int, int | None] | None = None

    def take(self, place: dict[str, Any]) -> None:
        """Joins the line: at its end, or as `place` says when the page asked for it."""
        taken, asked = place.pop("take", None), time.time()
        with self.line.alone():
            self.line.write(
                self.name,
                {
                    "pid": os.getpid(),
                    "asked": asked,
                    "order": asked,
                    "flags": self.flags,
                    "state": STOPPING if taken else WAITING,
                    "wanted": RUN,
                    **checkout(self.root),
                    **place,
                },
            )
            if taken:
                # A run started outside the line, which the page cannot tell anything.
                self.end(taken, CANCELED if place.get("wanted") == CANCEL else PAUSED)
                self.line.change(self.name, state=WAITING)

    def end(self, pid: int, why: str) -> None:
        """Ends the run a process started, or the process alone when its run has not begun."""
        run = current_run(self.kind)
        if run and run.pid in tree(pid):
            end_run(self.kind, run, pid, why)
        else:
            stop(pid)

    def halt(self, why: str) -> None:
        """Ends the run. The lock is held, so the next one waits until its devices are closed."""
        if not self.run:
            return
        self.line.change(self.name, state=STOPPING)
        self.end(self.run.pid, why)
        with contextlib.suppress(subprocess.TimeoutExpired):
            self.run.wait(20)
        self.run = None

    def leave(self) -> None:
        if self.run and self.run.poll() is None:
            with self.line.alone():
                self.halt(CANCELED)
        self.line.leave(self.name)

    def follow(self) -> int | None:
        """Does what is wanted of the place now, and answers with the exit code once it is over."""
        # A run that ended by itself is over, whatever was asked of it meanwhile.
        if self.run and (code := self.run.poll()) is not None:
            return code
        wanted = self.line.read(self.name)["wanted"]
        if wanted == CANCEL:
            self.halt(CANCELED)
            print("Canceled from the live page", flush=True)
            return CANCELED_CODE
        if wanted == RUN:
            if not self.run:
                self.go_if_first()
            return None
        if self.run:
            self.halt(PAUSED)
            print(
                "Paused from the live page. What passed already replays from the cache when it goes on.",
                flush=True,
            )
            self.line.change(self.name, state=WAITING)
        # Only a hold lasts. One that let another run pass waits for its turn again.
        if self.line.read(self.name)["wanted"] == YIELD:
            self.line.change(self.name, wanted=RUN)
        return None

    def go_if_first(self) -> None:
        rows = processes()
        places = self.line.places(rows)
        order = next((one["order"] for one in places if one["id"] == self.name), 0)
        ahead = [
            one
            for one in places
            if one["id"] != self.name
            and (one["state"] != WAITING or (one["wanted"] != HOLD and one["order"] < order))
        ]
        current = current_run(self.kind, rows)
        if ahead or current:
            # A run started outside the line holds no place in the line, but it is ahead all the same.
            is_plain = bool(current) and not under_way(ahead)
            self.tell(len(ahead) + is_plain, current.pid if current else None)
            return
        where = checkout(self.root)
        self.line.change(self.name, state=RUNNING, **where)
        print(f"Starting {named(where)}", flush=True)
        self.run = subprocess.Popen(
            [*self.kind.command, *self.flags],
            cwd=self.root,
            stdin=subprocess.DEVNULL,
            env=self.env,
        )

    def tell(self, count: int, pid: int | None) -> None:
        """Says what the place waits for, once each time that changes."""
        if self.said == (count, pid):
            return
        self.said = (count, pid)
        where = folder_of(pid) if pid else None
        current = f", now on {named(checkout(where))}" if where else ""
        print(f"Waiting in line: {count} ahead{current}", flush=True)


def wait_and_run(
    kind: Kind, flags: list[str], *, env: dict[str, str] | None = None, **place: Any
) -> int:
    """Runs a kind in this checkout after every run asked for before it on this Mac, and answers with
    its exit code."""
    root = checkout(Path.cwd())["root"]
    if not (Path(root) / kind.needs).exists():
        sys.exit(f"{root} has no {kind.needs}: start this from a maester checkout.")
    asked = json.loads(os.environ.pop(PLACE, "{}"))
    for number in (signal.SIGTERM, signal.SIGHUP, signal.SIGINT):
        signal.signal(number, lambda got, _: sys.exit(128 + got))
    turn = Turn(kind, root, flags, {**os.environ, **(env or {}), TURN: "1"})
    try:
        turn.take({**place, **asked})
        # The page outlives this run when others wait behind it, and a second one leaves by itself.
        start(HERE / "live.py", kind.name, cwd=root, log=kind.folder / "live.log")
        while True:
            with turn.line.alone():
                code = turn.follow()
            if code is not None:
                return code
            time.sleep(1.5)
    finally:
        turn.leave()
