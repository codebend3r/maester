"""Repairs a Radarr collection whose root folder is gone, as when a library moves to another
NAS: its movies are repointed, but the collection keeps the old root and Radarr reports it."""

from __future__ import annotations

from typing import Protocol

from sparrow.clients.arr import Health
from sparrow.clients.arr_records import RootFolder
from sparrow.clients.radarr import Collection
from sparrow.nightly.classify import Item, parent_of
from sparrow.nightly.disk import Disk, Lister
from sparrow.nightly.paths import InvalidPath, Outcome

# Radarr's own check for this, by the name its health findings carry.
COLLECTION_ROOT_CHECK = "MovieCollectionRootFolderCheck"


class Rerooter(Lister, Protocol):
    async def root_folders(self) -> list[RootFolder]: ...
    async def collections(self) -> list[Collection]: ...
    async def put_collection_root(self, collection_id: int, root: str) -> None: ...


async def repair_reported_collections(
    arr: Rerooter, items: list[Item], errors: list[Health], *, dry_run: bool
) -> tuple[list[InvalidPath], list[Health]]:
    """Repairs the collections when Radarr reports them; what became of each, and the health
    errors that still stand. Radarr's own report goes once every one is repointed."""
    if not any(h.source == COLLECTION_ROOT_CHECK for h in errors):
        return [], errors
    repairs = await repair_collection_roots(arr, items, dry_run=dry_run)
    if not repairs or any(r.outcome is not Outcome.REPOINTED for r in repairs):
        return repairs, errors
    return repairs, [h for h in errors if h.source != COLLECTION_ROOT_CHECK]


async def repair_collection_roots(
    arr: Rerooter, items: list[Item], *, dry_run: bool
) -> list[InvalidPath]:
    """A collection whose root is neither a root folder nor on the disk moves to the root
    folder its movies are in, when that is one and the same."""
    roots = {r.path.rstrip("/") for r in await arr.root_folders()}
    disk = Disk(arr)
    lost = [
        c
        for c in await arr.collections()
        if c.root.rstrip("/") not in roots and not await disk.has_folder(c.root)
    ]
    return [await _repair(arr, c, items, roots, dry_run=dry_run) for c in lost]


async def _repair(
    arr: Rerooter, collection: Collection, items: list[Item], roots: set[str], *, dry_run: bool
) -> InvalidPath:
    homes = {parent_of(i.path) for i in items if i.collection_tmdb_id == collection.tmdb_id} & roots
    if len(homes) != 1:
        return InvalidPath(collection.title, collection.root, Outcome.SCATTERED)
    (target,) = homes
    if dry_run:
        return InvalidPath(collection.title, collection.root, Outcome.WOULD_REPOINT, target)
    await arr.put_collection_root(collection.id, target)
    return InvalidPath(collection.title, collection.root, Outcome.REPOINTED, target)
