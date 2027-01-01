"""The processes of this Mac, as `ps` and `lsof` tell them."""

import contextlib
import os
import re
import signal
import subprocess
import time
from collections.abc import Iterable
from typing import NamedTuple

ROW = re.compile(r"\s*(\d+)\s+(\d+)\s+(\w+ \w+ +\d+ [\d:]+ \d+)\s+(.*)")


class Process(NamedTuple):
    pid: int
    parent: int
    start: str
    args: str

    @property
    def started(self) -> float:
        return time.mktime(time.strptime(self.start, "%a %b %d %H:%M:%S %Y"))

    @property
    def is_gone(self) -> bool:
        """Whether it has ended and only waits for its parent to notice."""
        return self.args.startswith(("(", "<defunct>"))


def said_by(*command: str, limit: int = 30, env: dict[str, str] | None = None) -> str:
    """What a command printed, or nothing when it is missing or hangs."""
    with contextlib.suppress(OSError, subprocess.TimeoutExpired):
        return subprocess.run(
            command, capture_output=True, text=True, errors="replace", timeout=limit, env=env
        ).stdout
    return ""


def processes() -> list[Process]:
    listed = said_by("ps", "-axo", "pid=,ppid=,lstart=,args=", env={**os.environ, "LC_ALL": "C"})
    rows = (ROW.match(line) for line in listed.splitlines())
    return [Process(int(row[1]), int(row[2]), row[3], row[4]) for row in rows if row]


def folder_of(pid: int) -> str | None:
    """The folder a process works in, or None when it is gone."""
    said = said_by("lsof", "-a", "-p", str(pid), "-d", "cwd", "-Fn", limit=5)
    return next((line[1:] for line in said.splitlines() if line.startswith("n/")), None)


def tree(pid: int) -> list[int]:
    """A process and everything it started, parents first."""
    rows, found = processes(), [pid]
    for one in found:
        found += [row.pid for row in rows if row.parent == one]
    return found


def signal_all(pids: Iterable[int], number: signal.Signals) -> None:
    for pid in pids:
        with contextlib.suppress(ProcessLookupError):
            os.kill(pid, number)
