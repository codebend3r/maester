"""The two kinds of run that have a page, a line and a history of their own."""

import re
from pathlib import Path
from typing import NamedTuple

from folders import DATA


class Kind(NamedTuple):
    # Its folder of data, and its address.
    name: str
    # What starts a run, and how `ps` shows it. `flags` are the run's own.
    command: tuple[str, ...]
    running: re.Pattern[str]
    # The script that waits in line for it, and the file a checkout has when it can be asked to.
    queue: str
    needs: str
    # The folders of logs its runs leave, by name.
    logs: str

    @property
    def folder(self) -> Path:
        return DATA / self.name


BUILD_ALL = ".claude/skills/run-ci-builds/run.sh"

E2E = Kind(
    name="e2e",
    command=("bun", "e2e"),
    running=re.compile(r"(\S*/)?bash (\S*/)?scripts/run_all_e2e\.sh(?P<flags>.*)"),
    queue="e2e_queue.py",
    needs="scripts/run_all_e2e.sh",
    logs="maester-e2e-*",
)
BUILDS = Kind(
    name="builds",
    command=("bash", BUILD_ALL),
    running=re.compile(rf"(\S*/)?bash (\S*/)?{re.escape(BUILD_ALL)}(?P<flags>.*)"),
    queue="builds_queue.py",
    # An older branch has the builds, but its script does not say how each one went.
    needs="scripts/live_pages/builds_queue.py",
    logs="ci-builds.*",
)
KINDS = {kind.name: kind for kind in (E2E, BUILDS)}
