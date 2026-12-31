"""Follows the run of one kind going on, in whichever checkout it is, then each one behind it."""

import json
import time
from pathlib import Path
from typing import Any

from checkouts import checkout
from folders import put
from history import History
from kinds import Kind
from line import WAITING, Line
from logs import born
from processes import folder_of
from runs import RESULTS, STOPPED, Run, current_run, folder_since, results, run_folders

# An item as the page draws it, beside the title of the shelf it stands on.
Shelved = tuple[str, dict[str, Any]]


def shelves(items: list[Shelved]) -> list[dict[str, Any]]:
    """The items under their shelf's title, both in the order they first come."""
    titles = dict.fromkeys(title for title, _ in items)
    return [
        {"title": title, "items": [one for on, one in items if on == title]} for title in titles
    ]


class RunView:
    """One run: its folder of logs, and the suites or builds it takes."""

    def __init__(self, folder: Path | None, taken: list[Any]):
        self.folder, self.taken = folder, taken

    def card(self, one: Any) -> Shelved:
        """What a suite or build is, however it goes."""
        raise NotImplementedError

    def item(self, one: Any, *, is_live: bool, halted: str | None) -> dict[str, Any]:
        """How a suite or build goes."""
        raise NotImplementedError

    def more(self, *, is_live: bool, halted: str | None) -> dict[str, Any]:
        """What only this kind of run tells the page."""
        return {}

    @property
    def done(self) -> int:
        return len(results(self.folder)) if self.folder else 0

    def read(self, *, is_live: bool) -> dict[str, Any]:
        # A run the page paused or canceled says so in its folder; what it was on did not fail.
        note = self.folder / STOPPED if self.folder else None
        halted = note.read_text() if note and note.exists() else None
        items = [
            (shelf, {**card, **self.item(one, is_live=is_live, halted=halted)})
            for one in self.taken
            for shelf, card in [self.card(one)]
        ]
        return {
            "shelves": shelves(items),
            "halted": halted,
            "started": born(self.folder) if self.folder else None,
            # The page takes no run without it, one still going on included.
            "ended": None,
            **self.more(is_live=is_live, halted=halted),
        }

    def past(self) -> dict[str, Any]:
        """The run once it is over, whatever its logs say."""
        ended = max((file.stat().st_mtime for file in self.folder.iterdir()), default=None)
        return {**self.read(is_live=False), "over": True, "ended": ended}


class Follower:
    """Follows a run started in any checkout, then each run queued behind it."""

    kind: Kind

    def __init__(self) -> None:
        self.line, self.history = Line(self.kind), History(self.kind)
        # The run the page follows, for the server to find a checkout by.
        self.about = self.kind.folder / "run.json"
        self.asked = time.time()
        self.run: Run | None = None
        self.where: dict[str, Any] | None = None
        # The pull request its place in the line names.
        self.pull: str | None = None
        self.view = self.view_of(Path.cwd(), [])
        self.saved: tuple[Path, int] | None = None
        self.fill_history()

    def view_of(self, root: Path, flags: list[str]) -> RunView:
        """A run of a checkout with these flags, before its folder is known."""
        raise NotImplementedError

    def old_view(self, folder: Path) -> RunView | None:
        """A run that is over, from its folder alone, or None when that says too little."""
        raise NotImplementedError

    def follow(self, run: Run) -> None:
        root = folder_of(run.pid)
        if not root:
            return
        # The last run may have ended since the last look.
        self.save()
        self.run, self.where, self.pull = run, checkout(root), None
        self.view = self.view_of(Path(root), run.flags)

    def save(self) -> None:
        """Keeps the run in the history, again only when more of it is over than when last kept."""
        folder = self.view.folder
        if not folder or not (folder / RESULTS).exists():
            return
        state = (folder, self.view.done)
        if state != self.saved:
            flags = self.run.flags if self.run else []
            self.history.keep(folder.name, {**self.view.past(), "where": self.where}, flags)
            self.saved = state

    def fill_history(self) -> None:
        """Adds the runs still on disk that no page followed; which branch they were is not known. One
        that is followed after all is kept again with its branch."""
        # Folders first: a run that has made one by now is then found going on.
        folders = run_folders(self.kind)
        run = current_run(self.kind)
        for folder in folders:
            is_live = run and born(folder) > run.started - 2
            if is_live or self.history.has(folder.name):
                continue
            if view := self.old_view(folder):
                self.history.keep(folder.name, {**view.past(), "where": None}, [])

    def find_folder(self) -> Path | None:
        """A run makes its folder just after it starts, so an older one is an earlier run's."""
        if self.run:
            return folder_since(self.kind, self.run.started, self.run.pid)
        return folder_since(self.kind, self.asked - 20)

    def is_over(self, *, is_live: bool) -> bool:
        folder = self.view.folder
        if not folder:
            return False
        is_all = self.view.done >= len(self.view.taken) > 0
        return is_all or (not is_live and time.time() - born(folder) > 10)

    def read(self) -> dict[str, Any]:
        run = current_run(self.kind)
        if run and (not self.run or run.pid != self.run.pid):
            self.follow(run)
        self.view.folder = self.view.folder or self.find_folder()
        if self.view.folder and self.where:
            put(self.about, json.dumps({"folder": self.view.folder.name, "where": self.where}))
        is_over = self.is_over(is_live=bool(run))
        seen = self.view.past() if is_over else {**self.view.read(is_live=bool(run)), "over": False}
        if is_over:
            self.save()
        places = self.line.places()
        current = self.line.current(places)
        self.pull = (current or {}).get("pr") or self.pull
        return {
            **seen,
            "where": self.where,
            "queue": [one for one in places if one["state"] == WAITING],
            "isNext": bool(places),
            # The run the buttons mean.
            "current": {key: current[key] for key in ("id", "state", "wanted")}
            if current
            else None,
        }
