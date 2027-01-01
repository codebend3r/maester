#!/usr/bin/env python3
"""Builds every app in this checkout, after every build run that was asked for before it on this Mac.

    builds_queue.py [names of builds] [--pr <n>]     from any maester checkout or worktree

The run-ci-builds skill's run.sh joins the line with this by itself on a Mac. `--pr` shows a pull
request's checks beside the builds. turn.py says how the line and the page work.
"""

import argparse
import sys

from kinds import BUILDS
from turn import wait_and_run


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument("names", nargs="*")
    parser.add_argument("--pr")
    asked = parser.parse_args()
    return wait_and_run(BUILDS, asked.names, pr=asked.pr)


if __name__ == "__main__":
    sys.exit(main())
