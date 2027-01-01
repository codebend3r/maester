"""The checkouts of the repo on this Mac, and the suites each one can run."""

import subprocess
from pathlib import Path
from typing import Any, NamedTuple

RUNNER = "scripts/run_all_e2e.sh"


class Suite(NamedTuple):
    """A row of `bun e2e --list`, or of a past run's own logs."""

    number: str
    title: str
    script: str
    lane: str


# Where the list puts each column, whether this Mac runs the suite last.
COLUMNS = ((0, 4), (4, 36), (36, 64), (64, 73), (73, None))


def suites(root: str | Path, *flags: str) -> list[Suite]:
    """The suites this Mac can run from a checkout, or those of them the flags pick."""
    said = subprocess.run(
        ["bash", RUNNER, "--list", *flags], cwd=root, capture_output=True, text=True
    ).stdout
    rows = ([row[start:end].strip() for start, end in COLUMNS] for row in said.splitlines()[1:])
    return [Suite(*row[:4]) for row in rows if row[4] == "yes"]


def git(folder: str | Path, *args: str) -> str:
    return subprocess.run(
        ["git", "-C", str(folder), *args], capture_output=True, text=True
    ).stdout.strip()


def checkout(folder: str | Path) -> dict[str, Any]:
    """The branch, commit and worktree of a checkout, for people to read."""
    root = git(folder, "rev-parse", "--show-toplevel") or str(folder)
    return {
        "root": root,
        "worktree": Path(root).name,
        "branch": git(folder, "branch", "--show-current"),
        "sha": git(folder, "rev-parse", "--short=9", "HEAD"),
        "path": root.replace(str(Path.home()), "~", 1),
    }


def worktrees(root: str | Path) -> list[Path]:
    """Every worktree of the repo, its first checkout first."""
    rows = git(root, "worktree", "list", "--porcelain").splitlines()
    return [Path(row.removeprefix("worktree ")) for row in rows if row.startswith("worktree ")]


def checkouts(root: str | Path, needs: str) -> list[dict[str, Any]]:
    """The checkouts that have a file a run needs."""
    return [checkout(folder) for folder in worktrees(root) if (folder / needs).exists()]
