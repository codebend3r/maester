"""The runs of this Mac: the one going on, and the folder of logs each one leaves."""

import tempfile
from pathlib import Path
from typing import NamedTuple

from kinds import Kind
from logs import born
from processes import Process, processes

RESULTS = "results"
STOPPED = "stopped"
OWNER = "pid"


class Run(NamedTuple):
    pid: int
    started: float
    flags: list[str]


class Result(NamedTuple):
    state: str
    # In minutes for a suite, in seconds for a build.
    took: int
    log: Path
    # A build's alone: whether Nx restored it.
    cache: str | None = None


def current_run(kind: Kind, rows: list[Process] | None = None) -> Run | None:
    """The run of a kind going on now on this Mac, the oldest if there are two."""
    matched = ((row, kind.running.match(row.args)) for row in rows or processes())
    found = {row.pid: (row, match["flags"].split()) for row, match in matched if match}
    # The script's own subshells look the same, but their parent is one of these.
    top = [
        Run(row.pid, row.started, flags)
        for row, flags in found.values()
        if "--list" not in flags and row.parent not in found
    ]
    return min(top, key=lambda run: run.started, default=None)


def run_folders(kind: Kind) -> list[Path]:
    """Every run's folder of logs, oldest first. macOS clears them after a few days."""
    return sorted(Path(tempfile.gettempdir()).glob(kind.logs), key=born)


def owner(folder: Path) -> int | None:
    """The process that made a run's folder, when its script says so."""
    file = folder / OWNER
    return int(file.read_text() or 0) if file.exists() else None


def folder_since(kind: Kind, moment: float, pid: int | None = None) -> Path | None:
    """The first folder made since, or within the two seconds `ps` rounds a start by: the process's
    own, where two runs began together."""
    made = [one for one in run_folders(kind) if born(one) > moment - 2]
    if not pid:
        return next(iter(made), None)
    own = (one for one in made if owner(one) == pid)
    return next(own, None) or next((one for one in made if not owner(one)), None)


def suite_logs(folder: Path) -> list[Path]:
    return sorted(folder.glob("[0-9][0-9]-*.log"))


def results(folder: Path) -> dict[str, Result]:
    """How each suite or build that is over ended, by its name."""
    file = folder / RESULTS
    rows = (row.split("|") for row in file.read_text().splitlines()) if file.exists() else ()
    return {
        name: Result(state, int(took), Path(log), *cache)
        for _, name, state, took, log, *cache in rows
    }
