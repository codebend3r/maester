#!/usr/bin/env python3
"""Keeps a live page up to date while builds or end to end suites run, and opens it.

    live.py e2e|builds     follows the run going on in any checkout, then each one behind it;
                           e2e_queue.py and builds_queue.py start it, and a second one leaves
    options: --no-open (do not open the browser)

The pages are http://localhost:4488/builds/ and http://localhost:4488/e2e/, served by serve.py.
"""

import argparse
import fcntl
import hashlib
import json
import subprocess
import time
from pathlib import Path
from typing import IO

import page
import serve
from builds import BuildRuns
from folders import put
from following import Follower
from github import PullRequest

from e2e import E2eRuns

FOLLOWERS: dict[str, type[Follower]] = {one.kind.name: one for one in (E2eRuns, BuildRuns)}
EVERY = 3
LIFE = 12 * 3600


class Design:
    """The page's own file, made again when its sources change, so that an open page follows."""

    def __init__(self, file: Path):
        self.file = file
        self.sources = page.sources()
        self.version = self.write()

    def write(self) -> str:
        drawn = page.build()
        put(self.file, drawn)
        return hashlib.sha256(drawn.encode()).hexdigest()[:12]

    def refresh(self) -> str:
        found = page.sources()
        # None are left once the worktree this started from is removed.
        if found and found != self.sources:
            self.sources = found
            try:
                self.version = self.write()
            except subprocess.CalledProcessError as wrong:
                print(f"The page did not build, so it stays as it was: {wrong.stderr}", flush=True)
        return self.version


def claim(folder: Path) -> IO[str] | None:
    """The lock of the one updater a page has, or None while another holds it. It waits a little,
    in case the last one is just leaving."""
    folder.mkdir(parents=True, exist_ok=True)
    lock = (folder / "live.lock").open("w")
    for _ in range(10):
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return lock
        except BlockingIOError:
            time.sleep(1)
    return None


def show(address: str) -> None:
    if subprocess.run(["open", "-a", "Zen", address], capture_output=True).returncode:
        subprocess.run(["open", address])


def follow(runs: Follower, *, is_opening: bool) -> None:
    kind, folder = runs.kind.name, runs.kind.folder
    design = Design(folder / "index.html")
    home = serve.ensure()
    url = f"{home}/{kind}/" if home else None
    end = time.time() + LIFE
    pull: PullRequest | None = None
    while True:
        found = runs.read()
        if runs.pull != (pull.number if pull else None):
            pull = PullRequest(runs.pull) if runs.pull else None
        remote = pull.read() if pull else None
        is_next = found["isNext"]
        is_done = found["over"] and not is_next and not (remote and remote["open"])
        data = {
            "kind": kind,
            "written": time.time(),
            "page": design.refresh(),
            "done": is_done,
            **found,
            "github": remote,
            "url": url,
        }
        put(folder / "data.js", f"receive({json.dumps(data, ensure_ascii=False)})\n")
        if is_opening:
            show(url or str(folder / "index.html"))
            is_opening = False
        # A paused run can stay in line for days, and the page with it.
        end = max(end, time.time() + 3600) if is_next else end
        if is_done or time.time() > end:
            return
        time.sleep(EVERY)


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument("kind", choices=FOLLOWERS)
    parser.add_argument("--no-open", action="store_true")
    args = parser.parse_args()
    runs = FOLLOWERS[args.kind]
    lock = claim(runs.kind.folder)
    if not lock:
        print("The page is already live, and shows every run and the line behind it.")
        return
    follow(runs(), is_opening=not args.no_open)


if __name__ == "__main__":
    main()
