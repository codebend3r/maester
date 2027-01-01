"""Where the live pages keep what they know: one folder a Mac, shared by every checkout of the repo.

The code is each checkout's own, but the line of end to end runs, the history and the pages
themselves must be the same whichever worktree starts them.
"""

import os
import subprocess
import sys
from pathlib import Path

from checkouts import worktrees

HERE = Path(__file__).resolve().parent
DATA = Path(os.environ.get("LIVE_PAGES_HOME", Path.home() / ".claude" / "live-pages"))

# This checkout, then the repo's first one, which outlives the worktrees beside it. Read once, as
# this starts: the server lives on after the worktree that started it is removed.
CHECKOUT = HERE.parent.parent
CHECKOUTS = (CHECKOUT, *worktrees(CHECKOUT)[:1])


def tool(name: str, root: str | Path) -> Path:
    """A file of the live pages: the checkout's own, or ours where its branch has none yet."""
    found = (Path(one) / "scripts" / "live_pages" / name for one in (root, *CHECKOUTS))
    return next((file for file in found if file.exists()), HERE / name)


def start(script: Path, *args: str, cwd: str | Path, log: Path, **env: str) -> None:
    """Starts one of the live pages' scripts, which lives on after this one ends."""
    log.parent.mkdir(parents=True, exist_ok=True)
    with log.open("a") as out:
        subprocess.Popen(
            [sys.executable, str(script), *args],
            cwd=cwd,
            stdin=subprocess.DEVNULL,
            stdout=out,
            stderr=out,
            start_new_session=True,
            env={**os.environ, **env},
        )


def put(path: Path, text: str) -> None:
    """Writes a file whole and then moves it in place, so no reader finds half of it."""
    path.parent.mkdir(parents=True, exist_ok=True)
    draft = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    draft.write_text(text)
    os.replace(draft, path)
