"""Files every title still in Seerr's Requests folder into its library, through the arr so
its paths stay right: a move is `PUT /series/{id}?moveFiles=true` (or `/movie`)."""

from __future__ import annotations

import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any, ClassVar, Protocol

from sparrow.clients.arr import Command
from sparrow.clients.arr_records import ArrService
from sparrow.nightly.classify import (
    MOVIE_DESTINATIONS,
    TV_DESTINATIONS,
    Destination,
    Item,
    destination_path,
    first_movie_kind,
    first_tv_kind,
    is_under,
    movie_candidates,
    tv_candidates,
)
from sparrow.nightly.claude import AskClaude
from sparrow.nightly.disk import Disk, Lister

# Asks which of the options fits a title; None when there is no one to ask, or no answer.
Decide = Callable[[Item, list[str]], Awaitable[str | None]]

DECIDE_SYSTEM = (
    "You file a requested title into a media library. Answer with exactly one word from the "
    "options, nothing else."
)
DECIDE_TOKENS = 20
MOVE_COMMANDS = ("MoveSeries", "MoveMovie")
RUNNING = ("queued", "started")


def make_decide(ask: AskClaude | None) -> Decide:
    """Claude picks among the options; without a key every title takes the rules' first pick."""

    async def nobody(item: Item, options: list[str]) -> str | None:
        return None

    if ask is None:
        return nobody

    async def decide(item: Item, options: list[str]) -> str | None:
        prompt = (
            f"Title: {item.title}\nGenres: {', '.join(item.genres)}\n"
            f"Runtime: {item.runtime} minutes\nOverview: {item.overview}\n"
            f"Options: {', '.join(options)}"
        )
        try:
            answer = await ask(DECIDE_SYSTEM, prompt, DECIDE_TOKENS)
        except Exception:  # a failed call falls back to the rules, like no answer
            return None
        return re.sub(r"[^a-z-]", "", answer.lower())

    return decide


async def _pick[K: str](item: Item, decide: Decide, options: list[K], fallback: K) -> K:
    """The rules pick when there is no real choice; with several options the model answers,
    and only one of the options counts."""
    if len(options) < 2:
        return next(iter(options), fallback)
    answer = await decide(item, list(options))
    return next((kind for kind in options if kind == answer), fallback)


async def _tv(item: Item, decide: Decide) -> Destination:
    return TV_DESTINATIONS[await _pick(item, decide, tv_candidates(item), first_tv_kind(item))]


async def _movie(item: Item, decide: Decide) -> Destination:
    candidates = movie_candidates(item)
    options = ["movie", *candidates] if candidates else []
    return MOVIE_DESTINATIONS[await _pick(item, decide, options, first_movie_kind(item))]


# Lidarr has no requests to file.
CHOOSERS: dict[ArrService, Callable[[Item, Decide], Awaitable[Destination]] | None] = {
    "sonarr": _tv,
    "radarr": _movie,
    "lidarr": None,
}


@dataclass
class Organized:
    moved: list[str] = field(default_factory=list)
    held: list[str] = field(default_factory=list)


class Mover(Lister, Protocol):
    service: ClassVar[ArrService]

    async def commands(self) -> list[Command]: ...
    async def put_title(self, record: dict[str, Any], *, move_files: bool) -> None: ...


def _moving(commands: list[Command]) -> set[int]:
    """Ids of the titles a move is already queued or running for, so a second night does
    not queue it twice."""
    running = [c for c in commands if c.name in MOVE_COMMANDS and c.status in RUNNING]
    ids = [i for c in running for i in (c.body.get("seriesId"), *(c.body.get("movieIds") or []))]
    return {i for i in ids if isinstance(i, int) and not isinstance(i, bool) and i > 0}


async def organize_requests(
    arr: Mover, items: list[Item], requests_root: str | None, decide: Decide, *, dry_run: bool
) -> Organized:
    choose = CHOOSERS[arr.service]
    staged = [i for i in items if requests_root and is_under(i.path, requests_root)]
    organized = Organized()
    if choose is None or not staged:
        return organized
    disk = Disk(arr)
    busy = _moving(await arr.commands())
    for item in staged:
        if item.id in busy:
            organized.held.append(f"{item.title}: a move is already running")
            continue
        destination = await choose(item, decide)
        target = destination_path(arr.service, item, destination)
        if not await disk.has_folder(destination.root):
            reason = f"{destination.root} is not a folder the instance can see"
            organized.held.append(f"{item.title}: {reason}")
            continue
        if await disk.has_folder(target):
            organized.held.append(f"{item.title}: {target} already exists, merge by hand")
            continue
        if not dry_run:
            await arr.put_title({**(item.record or {}), "path": target}, move_files=True)
        organized.moved.append(f"{item.title}: {item.path} to {target}")
    return organized
