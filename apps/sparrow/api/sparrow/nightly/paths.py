"""Repairs a title whose path points at a folder that is gone."""

from __future__ import annotations

import enum
from dataclasses import dataclass
from typing import Any, Protocol

from sparrow.nightly.classify import Item, base_of, is_under, parent_of
from sparrow.nightly.disk import Disk, Lister


class Outcome(enum.StrEnum):
    """What became of an invalid path; the phrases are also the report's words."""

    REPOINTED = "repointed to the folder that exists"
    WOULD_REPOINT = "would repoint"
    NOWHERE = "no folder of that name exists anywhere else, fix by hand"
    SEVERAL = "folders of that name exist in several places, fix by hand"
    SCATTERED = "its movies share no one root folder, fix by hand"


@dataclass(frozen=True)
class InvalidPath:
    title: str
    path: str
    outcome: Outcome
    target: str | None = None  # the folder it was, or would be, repointed to

    @property
    def unresolved(self) -> bool:
        """A person has to fix it."""
        return self.target is None

    def described(self) -> str:
        return self.outcome if self.target is None else f"{self.outcome} {self.target}"


class Repointer(Lister, Protocol):
    async def put_title(self, record: dict[str, Any], *, move_files: bool) -> None: ...
    async def rescan(self, title_id: int) -> int: ...


async def repair_invalid_paths(
    arr: Repointer, items: list[Item], missing_roots: list[str], *, dry_run: bool
) -> list[InvalidPath]:
    """A path is invalid when it sits under a root the arr reports missing, or when files are
    tracked in a folder the disk lacks. A title with no files yet may have no folder, so
    that alone is not a fault. One with exactly one folder of its name in another library
    folder is repointed there (`moveFiles=false`) and rescanned."""
    disk = Disk(arr)
    flagged = [
        item
        for item in items
        if any(is_under(item.path, root) for root in missing_roots)
        or (item.file_count > 0 and not await disk.has_folder(item.path))
    ]
    parents = [
        parent
        for parent in dict.fromkeys(parent_of(item.path) for item in items)
        if not any(parent == root or is_under(parent, root) for root in missing_roots)
    ]
    return [await _repair(arr, disk, item, parents, dry_run=dry_run) for item in flagged]


async def _repair(
    arr: Repointer, disk: Disk, item: Item, parents: list[str], *, dry_run: bool
) -> InvalidPath:
    folder = base_of(item.path)
    candidates = [
        f"{parent}/{folder}" for parent in parents if await disk.has_folder(f"{parent}/{folder}")
    ]
    if not candidates:
        return InvalidPath(item.title, item.path, Outcome.NOWHERE)
    if len(candidates) > 1:
        return InvalidPath(item.title, item.path, Outcome.SEVERAL)
    (target,) = candidates
    if dry_run:
        return InvalidPath(item.title, item.path, Outcome.WOULD_REPOINT, target)
    await arr.put_title({**(item.record or {}), "path": target}, move_files=False)
    await arr.rescan(item.id)
    return InvalidPath(item.title, item.path, Outcome.REPOINTED, target)
