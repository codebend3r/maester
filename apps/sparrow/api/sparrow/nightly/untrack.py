"""Unmonitors what is already on disk so it is never grabbed again; what is missing stays
monitored. One way by design: a title with a file is never monitored again here."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import ClassVar, Protocol

from sparrow.clients.arr import SHAPES, Child
from sparrow.clients.arr_records import ArrService
from sparrow.nightly.classify import Item


@dataclass
class Untracked:
    count: int = 0
    skipped: list[str] = field(default_factory=list)  # titles the arr could not list


class Untracker(Protocol):
    service: ClassVar[ArrService]

    async def children(self, title_id: int) -> list[Child]: ...
    async def unmonitor(self, ids: list[int]) -> None: ...


async def untrack_downloaded(arr: Untracker, items: list[Item], *, dry_run: bool) -> Untracked:
    """A movie is unmonitored as itself; a series or an artist through its episodes or albums."""
    if SHAPES[arr.service].children is None:
        ids = [i.id for i in items if i.monitored and i.file_count > 0]
        if ids and not dry_run:
            await arr.unmonitor(ids)
        return Untracked(len(ids))
    untracked = Untracked()
    # One title at a time: a title the arr cannot list (Lidarr 500s on an artist with a
    # duplicate album) is skipped, not the whole instance.
    for item in (i for i in items if i.file_count > 0):
        try:
            ids = [c.id for c in await arr.children(item.id) if c.monitored and c.downloaded]
            if ids and not dry_run:
                await arr.unmonitor(ids)
        except Exception as exc:  # the title is reported and the rest carry on
            untracked.skipped.append(f"{item.title}: {str(exc).splitlines()[0]}")
            continue
        untracked.count += len(ids)
    return untracked
