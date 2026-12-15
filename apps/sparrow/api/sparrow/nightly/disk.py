"""Whether a folder exists, from the arr's own view of its disk."""

from __future__ import annotations

from typing import Protocol

from sparrow.nightly.classify import parent_of


class Lister(Protocol):
    async def folders(self, parent: str) -> set[str]: ...


class Disk:
    """Existence is read from the parent folder's listing, each parent listed once, since
    the arr's `filesystem/type` answers `folder` for any path."""

    def __init__(self, arr: Lister):
        self.arr = arr
        self.listings: dict[str, set[str]] = {}

    async def has_folder(self, path: str) -> bool:
        parent = parent_of(path)
        if parent not in self.listings:
            self.listings[parent] = await self.arr.folders(parent)
        return path.rstrip("/") in self.listings[parent]
