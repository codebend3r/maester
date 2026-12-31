#!/usr/bin/env python3
"""Runs `bun e2e` in this checkout, after every run that was asked for before it on this Mac.

    e2e_queue.py [bun e2e's own flags]     from any maester checkout or worktree

It waits for a plain `bun e2e` too. turn.py says how the line and the page work.
"""

import subprocess
import sys
from pathlib import Path

from folders import HERE
from kinds import E2E
from stopping import XCODE
from turn import wait_and_run


def main(flags: list[str]) -> int:
    if "--list" in flags:
        return subprocess.run([*E2E.command, *flags]).returncode
    xcode = {"DEVELOPER_DIR": XCODE["DEVELOPER_DIR"]}
    env = {
        **(xcode if Path(XCODE["DEVELOPER_DIR"]).exists() else {}),
        "PW_TEST_REPORTER": str(HERE / "playwrightReporter.ts"),
    }
    return wait_and_run(E2E, flags, env=env)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
