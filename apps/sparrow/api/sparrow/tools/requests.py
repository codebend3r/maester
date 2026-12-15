"""Requests through Seerr, made as the friend who asked.

`request_media` asks for the standard (1080p) copy. `request_media_4k` is a
trusted-tier tool the friend tier never sees. When Seerr leaves either
request pending, it waits there for the admin, who decides it in Seerr. For
shows, seasons already on the server or already requested are left out and
reported, counted the way Seerr counts them.

A 4K request is refused when the volume Seerr's 4K server puts it on is
past `STORAGE_PAUSE_4K_PERCENT` full, or its space can't be read: nothing
goes to Seerr, and the friend is told why. When nothing is requested
(Seerr's refusals: quota, permission, duplicates; or nothing left to ask
for), the tool refuses (`Refused`) with one sentence to relay.

A friend who wants an English dub gets the configured dub tag added to the
request (Seerr stores it on the request and hands it to Sonarr or Radarr,
where a release profile can prefer dual-audio releases), and the configured
dual-audio quality profile when that server has one.

`follow_show` is the one arr write here: it monitors a show in the Sonarr
holding its standard copy (`sparrow/library.py`) so future seasons
download as they air, and only on the host the caller names when that host
really is the owner.
"""

from __future__ import annotations

import asyncio
from dataclasses import asdict, dataclass, replace
from typing import Annotated, Any

from pydantic import Field

from sparrow.agent.tools import Refused, Result, Tier, ToolContext, tool
from sparrow.clients import ClientError, Services
from sparrow.clients.seerr import (
    ArrServer,
    MediaDetails,
    MediaRequest,
    MediaStatus,
    Refusal,
    RequestRefused,
    RequestStatus,
    Routing,
    Seerr,
)
from sparrow.config import Settings
from sparrow.kinds import KINDS
from sparrow.library import Library, NotLocated, OwnerUnknown, show_owner_on
from sparrow.media import MediaType, version_label
from sparrow.storage import Space, volumes_of
from sparrow.store import LinkedUser
from sparrow.tools.args import TmdbId

# A 4K copy runs roughly four to six times the size of a 1080p encode.
UHD_SIZE_FACTOR = (4, 6)

REFUSALS = {
    Refusal.PERMISSION: "Seerr doesn't allow this account to make that kind of request; "
    "the admin can change that.",
    Refusal.DUPLICATE: "It has already been requested.",
    Refusal.NO_SEASONS: "Every season asked for is already on the server or requested.",
    Refusal.BLOCKLISTED: "That title is blocklisted on this server.",
}

# What request_media and request_media_4k take besides the title.
Seasons = Annotated[
    list[int] | None,
    Field(
        description='TV only: the season numbers asked for ("season 2 and 3" is [2, 3]). '
        "Omit for every season; [] requests none, for following future seasons only."
    ),
]
LatestSeason = Annotated[
    bool, Field(description='TV only: just the newest season ("just the latest").')
]
EnglishDub = Annotated[
    bool, Field(description="The user wants English audio (anime): prefer dual-audio releases.")
]


@dataclass(frozen=True)
class SeasonPlan:
    request: list[int]
    # Seasons asked for but not requested, with where each already stands.
    left_out: dict[int, str]


def plan_seasons(
    details: MediaDetails, asked: list[int] | None, latest: bool, is_4k: bool
) -> SeasonPlan | Refused:
    """Which asked-for seasons to request: those Seerr would not already count as present."""
    if asked is not None and latest:
        return Refused("pass seasons or latest_season, not both")
    known = {s.number: s for s in details.seasons}
    if latest:
        wanted = [max(known)] if known else []
    elif asked is None:
        wanted = sorted(known)
    else:
        missing = sorted(set(asked) - set(known))
        if missing:
            return Refused(f"{details.display} has no season {missing}; it has {sorted(known)}")
        wanted = sorted(set(asked))
    statuses = {n: known[n].status_for(is_4k) for n in wanted}
    return SeasonPlan(
        request=[n for n, status in statuses.items() if status.requestable],
        left_out={n: status.label for n, status in statuses.items() if not status.requestable},
    )


@dataclass(frozen=True)
class Submitted:
    request: MediaRequest
    reply: dict[str, Any]


async def dub_routing(
    seerr: Seerr, settings: Settings, details: MediaDetails, is_4k: bool
) -> tuple[Routing | None, dict[str, Any]]:
    """Where a dub request goes: Seerr's own tags plus the dub tag, and the dub profile."""
    kind = KINDS[details.media_type].service
    servers = await seerr.servers(kind)
    server = next((s for s in servers if s.is_4k == is_4k and s.is_default), None)
    if server is None:
        return None, {"dub": "Seerr has no default server for this; requested without the dub tag."}
    options = await seerr.server_options(kind, server.id)
    tag = options.tag(settings.dub_tag)
    if tag is None:
        return None, {
            "dub": f"{server.name} has no '{settings.dub_tag}' tag, so the dub preference "
            "couldn't be attached; the admin can add the tag."
        }
    # Request tags replace the ones Seerr would apply, so keep those.
    base = options.anime_tags if details.seerr_anime else options.default_tags
    tags = tuple(dict.fromkeys((*base, tag.id)))
    profile = options.profile(settings.dub_profile) if settings.dub_profile else None
    routing = Routing(server.id, tags, profile.id if profile else None)
    return routing, {"dub": {"tag": tag.name, "profile": profile.name if profile else None}}


@dataclass(frozen=True)
class Planned:
    """What a request would ask Seerr for: a show's seasons (None for a movie), and the reply."""

    seasons: list[int] | None
    reply: dict[str, Any]


def plan_request(
    details: MediaDetails, seasons: list[int] | None, latest_season: bool, *, is_4k: bool
) -> Planned | Refused:
    """What to request, leaving out what is already there; refused when nothing is left."""
    version = version_label(is_4k)
    reply: dict[str, Any] = {"title": details.display, "version": version}
    nothing = f"Nothing was requested for {details.display} in {version}"
    if details.media_type == MediaType.TV:
        plan = plan_seasons(details, seasons, latest_season, is_4k)
        if isinstance(plan, Refused):
            return plan
        if plan.left_out:
            reply["left_out"] = [{"season": n, "status": s} for n, s in plan.left_out.items()]
        if not plan.request:
            there = "; ".join(f"season {n} is {s}" for n, s in plan.left_out.items())
            why = (
                f"{REFUSALS[Refusal.NO_SEASONS]} ({there})"
                if there
                else "no seasons were asked for."
            )
            return Refused(f"{nothing}: {why}")
        return Planned(plan.request, reply)
    if seasons is not None or latest_season:
        return Refused("seasons are for TV shows only")
    if not (status := details.status_for(is_4k)).requestable:
        return Refused(f"{nothing}: it's {status.label}.")
    return Planned(None, reply)


async def submit(
    ctx: ToolContext,
    details: MediaDetails,
    planned: Planned,
    *,
    is_4k: bool,
    english_dub: bool = False,
) -> Submitted | Refused:
    """Request what's planned in Seerr as the caller; refused, saying why, when Seerr
    didn't take it."""
    user = ctx.linked_user()
    seerr = ctx.services.seerr
    reply = dict(planned.reply)
    routing = None
    if english_dub:
        routing, dub = await dub_routing(seerr, ctx.settings, details, is_4k)
        reply.update(dub)
    try:
        request = await seerr.create_request(
            details.media_type,
            details.tmdb_id,
            as_user=user.seerr_user_id,
            is_4k=is_4k,
            seasons=planned.seasons,
            routing=routing,
        )
    except RequestRefused as refused:
        reason = await explain(seerr, user, refused, details.media_type)
        return Refused(f"Seerr didn't take the request for {details.display}: {reason}")
    return Submitted(
        request,
        {
            **reply,
            "requested": True,
            "request_id": request.id,
            "auto_approved": request.status == RequestStatus.APPROVED,
            **({"seasons": list(request.seasons)} if request.seasons else {}),
        },
    )


async def explain(
    seerr: Seerr, user: LinkedUser, refused: RequestRefused, media_type: MediaType
) -> str:
    if refused.reason != Refusal.QUOTA:
        return REFUSALS[refused.reason]
    quota = (await seerr.quota(user.seerr_user_id)).of(media_type)
    kind = "movie" if media_type == MediaType.MOVIE else "TV season"
    return (
        f"That's over this account's {kind} request quota: {quota.used} of {quota.limit} used "
        f"in the last {quota.days} days. Room frees up as older requests age out."
    )


async def standard_copy_bytes(services: Services, details: MediaDetails) -> int | None:
    """Size of the 1080p copy on the server, or None when no arr has it."""
    owner = await (await Library.load(services)).owner(details, is_4k=False)
    if owner is None:
        return None
    return sum(f.size_bytes for f in await owner.files()) or None


@dataclass(frozen=True)
class SizeTradeoff:
    """What a 1080p copy already on the server takes, beside what 4K would."""

    standard_copy: str | None = None  # where the 1080p copy stands; None with no copy
    standard_copy_gb: float | None = None
    estimated_4k_gb: str | None = None  # "40-80"
    standard_copy_size: str | None = None  # why the size is unknown, when it is

    def reply(self) -> dict[str, Any]:
        """The fields known, as the request's reply carries them."""
        return {k: v for k, v in asdict(self).items() if v is not None}

    def note(self) -> str:
        if self.standard_copy_gb is None:
            return ""
        return (
            f"The 1080p copy is {self.standard_copy_gb} GB; 4K would be about "
            f"{self.estimated_4k_gb} GB."
        )


async def size_tradeoff(services: Services, details: MediaDetails) -> SizeTradeoff:
    """What a 1080p copy already takes, so the 4K request can be weighed against it."""
    if details.status not in (MediaStatus.AVAILABLE, MediaStatus.PARTIALLY_AVAILABLE):
        return SizeTradeoff()
    label = details.status.label
    try:
        size = await standard_copy_bytes(services, details)
    except (OwnerUnknown, ClientError) as exc:  # an estimate is not worth failing the request
        return SizeTradeoff(label, standard_copy_size=f"unknown ({exc})")
    if not size:
        return SizeTradeoff(label)
    gb = size / 1e9
    low, high = UHD_SIZE_FACTOR
    return SizeTradeoff(label, round(gb, 1), f"{round(gb * low)}-{round(gb * high)}")


@tool(
    "request_media",
    "Request a movie or show in the standard (1080p) version through Seerr, as the user, so "
    "their quotas apply. For shows, pass the seasons asked for (or latest_season); seasons "
    "already on the server or requested are left out and listed in left_out. Set "
    "english_dub when they want English audio. Returns the Seerr request id and whether it "
    "was approved automatically; when nothing was requested, it refuses and says why.",
    tier=Tier.FRIEND,
)
async def request_media(
    ctx: ToolContext,
    tmdb_id: TmdbId,
    media_type: MediaType,
    seasons: Seasons = None,
    latest_season: LatestSeason = False,
    english_dub: EnglishDub = False,
) -> dict[str, Any] | Result:
    details = await ctx.services.seerr.media_details(media_type, tmdb_id)
    planned = plan_request(details, seasons, latest_season, is_4k=False)
    if isinstance(planned, Refused):
        return planned
    submitted = await submit(ctx, details, planned, is_4k=False, english_dub=english_dub)
    if isinstance(submitted, Refused):
        return submitted
    return answer(submitted)


# What the model is told about a request Seerr left pending.
WAITS_IN_SEERR = (
    "Seerr left this request pending: it waits there for the admin to approve. Tell the user "
    "it now waits on the admin."
)


def answer(submitted: Submitted) -> dict[str, Any]:
    """The reply; one Seerr left pending says it waits on the admin there."""
    if submitted.request.status != RequestStatus.PENDING:
        return submitted.reply
    return {**submitted.reply, "pending": WAITS_IN_SEERR}


@tool(
    "request_media_4k",
    "Request the 4K version of a movie or show through Seerr, as the user. Seerr sends it to "
    "its 4K server; unless Seerr approves it automatically, it then waits for the admin. "
    "When the 4K storage is nearly full it isn't sent, and the refusal says why. "
    "When a 1080p copy is already on the server the result gives its size and the 4K "
    "estimate, so you can explain the storage trade-off.",
    tier=Tier.TRUSTED,
)
async def request_media_4k(
    ctx: ToolContext,
    tmdb_id: TmdbId,
    media_type: MediaType,
    seasons: Seasons = None,
    latest_season: LatestSeason = False,
    english_dub: EnglishDub = False,
) -> dict[str, Any] | Result:
    seerr = ctx.services.seerr
    servers, details = await asyncio.gather(
        seerr.servers(KINDS[media_type].service), seerr.media_details(media_type, tmdb_id)
    )
    uhd = [s for s in servers if s.is_4k]
    if not uhd:
        return Refused("4K requests aren't set up on this server.")
    planned = plan_request(details, seasons, latest_season, is_4k=True)
    if isinstance(planned, Refused):
        return planned
    # Measured before the request exists, so a failed lookup cannot orphan it.
    tradeoff, full = await asyncio.gather(
        size_tradeoff(ctx.services, details), no_room_for_4k(ctx, details, uhd)
    )
    if full:
        return Refused(
            f"Nothing was requested for {details.display} in 4K: {full}, so 4K requests are "
            f"paused for now; ask the admin. {tradeoff.note()}".strip()
        )
    submitted = await submit(ctx, details, planned, is_4k=True, english_dub=english_dub)
    if isinstance(submitted, Refused):
        return submitted
    return answer(replace(submitted, reply={**submitted.reply, **tradeoff.reply()}))


async def no_room_for_4k(
    ctx: ToolContext, details: MediaDetails, uhd: list[ArrServer]
) -> str | None:
    """Why a 4K request can't go ahead because of space; None when there's room.

    The volume is the one Seerr's 4K server puts requests on (its root folder,
    or the arr's only one). Space that can't be read counts as no room: a
    download that wedges a NAS costs more than a request that waits.
    """
    limit = ctx.settings.guardrails.storage_pause_4k_percent
    server = next((s for s in uhd if s.is_default), uhd[0])
    library = Library(ctx.services, {})
    try:
        host = library.host_of(details.media_type, server)
        arr = library.clients(details.media_type)[host]
        roots, disks = await asyncio.gather(arr.root_folders(), arr.disk_space())
    except (OwnerUnknown, ClientError) as exc:
        return f"the 4K server's free space couldn't be read ({exc})"
    root = server.root_folder or (roots[0].path if len(roots) == 1 else "")
    if not root:
        return f"Seerr names no root folder for {server.name}, so its free space can't be told"
    volume = Space(tuple(volumes_of(host, roots, disks)), {}).holding(host, root)
    if volume is None:
        return f"{KINDS[details.media_type].arr_name} on {host} reports no free space for {root}"
    if volume.used_percent < limit:
        return None
    return (
        f"{volume.path} on {host}, where 4K {details.media_type}s go, is {volume.used_percent:g}% "
        f"full (the limit is {limit}%)"
    )


@tool(
    "follow_show",
    "Monitor a show in the Sonarr that owns it so future seasons download as they air "
    '("follow future seasons"). host is the owning Sonarr host that check_availability '
    "reports; the show must already be in Sonarr, which happens once a request is approved.",
    tier=Tier.FRIEND,
    host_param="host",
)
async def follow_show(
    ctx: ToolContext,
    tmdb_id: Annotated[int, Field(description="The show's TMDB id.")],
    host: Annotated[str, Field(description="The Sonarr host that owns the show.")],
) -> dict[str, Any] | Result:
    details = await ctx.services.seerr.media_details(MediaType.TV, tmdb_id)
    try:
        owner = await show_owner_on(ctx.services, details, host)
    except NotLocated as exc:
        return Refused(str(exc))
    await owner.follow()
    return {"followed": True, "title": details.display, "host": owner.host}
