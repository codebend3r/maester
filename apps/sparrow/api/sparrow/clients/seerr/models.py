"""What Seerr answers with, as typed records: titles, requests, quotas, servers.

Each record reads Seerr's own answer through pydantic (`sparrow/clients/wire.py`),
so the client and the fake share one shape. Status codes mirror Seerr's own enums.
"""

from __future__ import annotations

import enum
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from pydantic import AliasChoices, Field, ValidationInfo, model_validator
from pydantic.dataclasses import dataclass as record

from sparrow.clients.wire import RECORD, Count, Flag, Text, int_or_none
from sparrow.media import MediaType

# TMDB's "anime" keyword, the id Seerr itself uses to route anime to Sonarr's
# anime settings, and TMDB's Animation genre.
ANIME_KEYWORD, ANIMATION_GENRE = 210024, 16
TMDB_POSTER = "https://image.tmdb.org/t/p/w185"


class MediaStatus(enum.IntEnum):
    """Seerr's MediaStatus: where one version (standard or 4K) of a title stands."""

    UNKNOWN = 1
    PENDING = 2
    PROCESSING = 3
    PARTIALLY_AVAILABLE = 4
    AVAILABLE = 5
    BLOCKLISTED = 6
    DELETED = 7

    @property
    def label(self) -> str:
        return _MEDIA_LABELS[self]

    @property
    def requestable(self) -> bool:
        """Nothing on the server and nothing asked for yet, so a request would add it."""
        return self in (MediaStatus.UNKNOWN, MediaStatus.DELETED)


_MEDIA_LABELS = {
    MediaStatus.UNKNOWN: "not on the server",
    MediaStatus.PENDING: "requested, waiting for approval",
    MediaStatus.PROCESSING: "requested, downloading",
    MediaStatus.PARTIALLY_AVAILABLE: "partly on the server",
    MediaStatus.AVAILABLE: "on the server",
    MediaStatus.BLOCKLISTED: "blocklisted",
    MediaStatus.DELETED: "not on the server (removed)",
}


class RequestStatus(enum.IntEnum):
    PENDING = 1
    APPROVED = 2
    DECLINED = 3
    FAILED = 4
    COMPLETED = 5

    @property
    def label(self) -> str:
        return self.name.lower()


def _year(raw: dict[str, Any]) -> int | None:
    date = raw.get("releaseDate") or raw.get("firstAirDate") or ""
    return int(date[:4]) if date[:4].isdigit() else None


@record(frozen=True, config=RECORD)
class Results[T]:
    """A page of one of Seerr's lists."""

    results: tuple[T, ...] = ()


def _user_name(raw: dict[str, Any]) -> str:
    """A Seerr user as Seerr shows them."""
    return raw.get("displayName") or raw.get("username") or raw.get("email") or ""


@record(frozen=True, config=RECORD)
class SearchResult:
    tmdb_id: int
    media_type: MediaType
    title: str
    year: int | None
    overview: str
    poster_path: str | None
    status: MediaStatus
    status_4k: MediaStatus

    @property
    def poster_url(self) -> str | None:
        return f"{TMDB_POSTER}{self.poster_path}" if self.poster_path else None

    @model_validator(mode="before")
    @classmethod
    def _from_seerr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        info = data.get("mediaInfo") or {}
        return {
            "tmdb_id": data["id"],
            "media_type": data["mediaType"],
            "title": data.get("title") or data.get("name") or "",
            "year": _year(data),
            "overview": data.get("overview") or "",
            "poster_path": data.get("posterPath"),
            "status": info.get("status", MediaStatus.UNKNOWN),
            "status_4k": info.get("status4k", MediaStatus.UNKNOWN),
        }


@dataclass(frozen=True)
class ArrRef:
    """Where Seerr sent one copy of a title: its Radarr/Sonarr server, and the title's id there."""

    server_id: int
    media_id: int

    @classmethod
    def from_media(cls, media: dict[str, Any], is_4k: bool) -> ArrRef | None:
        suffix = "4k" if is_4k else ""
        server_id = media.get(f"serviceId{suffix}")
        media_id = media.get(f"externalServiceId{suffix}")
        if server_id is None or media_id is None:
            return None
        return cls(int(server_id), int(media_id))


@dataclass(frozen=True)
class Season:
    """One TMDB season of a show, with where it stands on the server."""

    number: int
    episodes: int
    status: MediaStatus
    status_4k: MediaStatus

    def status_for(self, is_4k: bool) -> MediaStatus:
        return self.status_4k if is_4k else self.status


@record(frozen=True, config=RECORD)
class MediaDetails:
    """A movie or show as Seerr describes it: TMDB facts plus the server's copies."""

    tmdb_id: int
    media_type: MediaType
    title: str
    year: int | None
    overview: str
    status: MediaStatus
    status_4k: MediaStatus
    arr: ArrRef | None = None  # the arr holding the standard copy, when Seerr sent it
    arr_4k: ArrRef | None = None
    tvdb_id: int | None = None
    collection_id: int | None = None
    seasons: tuple[Season, ...] = ()  # TV only; specials and unaired seasons left out
    keyword_ids: frozenset[int] = frozenset()
    genre_ids: frozenset[int] = frozenset()
    original_language: str = ""
    # Seerr's own id for the title, which issues are filed against; None
    # until Seerr tracks it (requested, or found on the server).
    media_id: int | None = None
    runtime_minutes: int | None = None  # a movie's, or a show's typical episode

    @property
    def display(self) -> str:
        return f"{self.title} ({self.year})" if self.year else self.title

    @property
    def seerr_anime(self) -> bool:
        """Seerr's own rule for sending a show to its anime Sonarr settings: TMDB's keyword."""
        return self.media_type == MediaType.TV and ANIME_KEYWORD in self.keyword_ids

    @property
    def anime_by_tmdb(self) -> bool:
        """TMDB tags it anime, or it is Japanese animation."""
        return ANIME_KEYWORD in self.keyword_ids or (
            ANIMATION_GENRE in self.genre_ids and self.original_language == "ja"
        )

    def status_for(self, is_4k: bool) -> MediaStatus:
        return self.status_4k if is_4k else self.status

    def arr_for(self, is_4k: bool) -> ArrRef | None:
        return self.arr_4k if is_4k else self.arr

    @model_validator(mode="before")
    @classmethod
    def _from_seerr(cls, data: Any, info: ValidationInfo) -> Any:
        """Seerr's movie or show, read with its `media_type` in `context`."""
        if not isinstance(data, dict):
            return data
        media = data.get("mediaInfo") or {}
        on_server = {int(s["seasonNumber"]): s for s in media.get("seasons") or []}
        seasons = []
        for tmdb_season in data.get("seasons") or []:
            number, episodes = int(tmdb_season["seasonNumber"]), int(tmdb_season["episodeCount"])
            # What Seerr itself offers as "all seasons": no specials, nothing unaired.
            if number > 0 and episodes > 0:
                known = on_server.get(number, {})
                seasons.append(
                    Season(
                        number,
                        episodes,
                        MediaStatus(known.get("status", MediaStatus.UNKNOWN)),
                        MediaStatus(known.get("status4k", MediaStatus.UNKNOWN)),
                    )
                )
        return {
            "tmdb_id": data["id"],
            "media_type": (info.context or {})["media_type"],
            "title": data.get("title") or data.get("name") or "",
            "year": _year(data),
            "overview": data.get("overview") or "",
            "status": media.get("status", MediaStatus.UNKNOWN),
            "status_4k": media.get("status4k", MediaStatus.UNKNOWN),
            "arr": ArrRef.from_media(media, is_4k=False),
            "arr_4k": ArrRef.from_media(media, is_4k=True),
            "tvdb_id": int_or_none(
                (data.get("externalIds") or {}).get("tvdbId") or media.get("tvdbId")
            ),
            "collection_id": int_or_none((data.get("collection") or {}).get("id")),
            "seasons": tuple(seasons),
            "keyword_ids": frozenset(int(k["id"]) for k in data.get("keywords") or []),
            "genre_ids": frozenset(int(g["id"]) for g in data.get("genres") or []),
            "original_language": data.get("originalLanguage") or "",
            "media_id": int_or_none(media.get("id")),
            "runtime_minutes": int_or_none(
                data.get("runtime") or next(iter(data.get("episodeRunTime") or []), None)
            ),
        }


def _part_order(part: dict[str, Any]) -> tuple[int, str]:
    """A collection's films oldest first, then by title; undated ones last."""
    return (_year(part) or 9999, part.get("title") or part.get("name") or "")


@record(frozen=True, config=RECORD)
class Collection:
    id: int
    name: Text = ""
    parts: tuple[SearchResult, ...] = ()

    @model_validator(mode="before")
    @classmethod
    def _from_seerr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        parts = ({"mediaType": MediaType.MOVIE, **p} for p in data.get("parts") or [])
        return {**data, "parts": tuple(sorted(parts, key=_part_order))}


@record(frozen=True, config=RECORD)
class MediaRequest:
    id: int
    status: RequestStatus
    media_type: MediaType
    tmdb_id: int
    is_4k: bool
    requested_by_id: int
    seasons: tuple[int, ...] = ()
    tvdb_id: int | None = None
    # Where this request's version (standard or 4K) stands.
    media_status: MediaStatus = MediaStatus.UNKNOWN
    requested_by_name: str = ""  # the requester as Seerr shows them
    created_at: str = ""  # ISO 8601, as Seerr gives it

    @property
    def created(self) -> datetime | None:
        return datetime.fromisoformat(self.created_at) if self.created_at else None

    @model_validator(mode="before")
    @classmethod
    def _from_seerr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        media = data.get("media") or {}
        is_4k = bool(data.get("is4k", False))
        return {
            "id": data["id"],
            "status": int(data.get("status", RequestStatus.PENDING)),
            "media_type": data.get("type") or media.get("mediaType"),
            "tmdb_id": int(media.get("tmdbId", 0)),
            "is_4k": is_4k,
            "requested_by_id": int((data.get("requestedBy") or {}).get("id", 0)),
            "seasons": tuple(int(s["seasonNumber"]) for s in data.get("seasons") or []),
            "tvdb_id": int_or_none(media.get("tvdbId")),
            "media_status": media.get("status4k" if is_4k else "status", MediaStatus.UNKNOWN),
            "requested_by_name": _user_name(data.get("requestedBy") or {}),
            "created_at": data.get("createdAt") or "",
        }


class Refusal(enum.StrEnum):
    QUOTA = "quota"
    PERMISSION = "permission"
    DUPLICATE = "duplicate"
    NO_SEASONS = "no_seasons"
    BLOCKLISTED = "blocklisted"


class RequestRefused(Exception):
    """Seerr said no to a request, and why."""

    def __init__(self, reason: Refusal, message: str):
        self.reason, self.message = reason, message
        super().__init__(f"{reason}: {message}")

    @classmethod
    def from_answer(cls, status: int, message: str) -> RequestRefused | None:
        """Classify Seerr's answer to POST /request; None when it is not a refusal.

        Seerr answers 403 for quota ("Movie Quota exceeded."), permission
        ("You do not have permission to make 4K movie requests.") and
        blocklisted media, 409 for a duplicate, and 202 when every season
        asked for is already on the server or requested.
        """
        if status == 409:
            return cls(Refusal.DUPLICATE, message)
        if status == 202:
            return cls(Refusal.NO_SEASONS, message)
        if status == 403:
            lowered = message.lower()
            if "quota" in lowered:
                return cls(Refusal.QUOTA, message)
            if "blocklist" in lowered:
                return cls(Refusal.BLOCKLISTED, message)
            return cls(Refusal.PERMISSION, message)
        return None


@record(frozen=True, config=RECORD)
class Quota:
    """One user's request allowance for a media type; `limit` None means unlimited."""

    limit: int | None = None
    days: int | None = None
    used: Count = 0
    remaining: int | None = None
    restricted: Flag = False

    @model_validator(mode="before")
    @classmethod
    def _from_seerr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        return {
            **data,
            "limit": data.get("limit") or None,
            "days": data.get("days") or None,
            "remaining": data.get("remaining") if data.get("limit") else None,
        }


@record(frozen=True, config=RECORD)
class Quotas:
    movie: Quota = Quota()
    tv: Quota = Quota()

    @model_validator(mode="before")
    @classmethod
    def _from_seerr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        return {"movie": data.get("movie") or {}, "tv": data.get("tv") or {}}

    def of(self, media_type: MediaType) -> Quota:
        return self.movie if media_type == MediaType.MOVIE else self.tv


UNLIMITED = Quota(limit=None, days=None, used=0, remaining=None, restricted=False)


@record(frozen=True, config=RECORD)
class Named:
    id: int
    name: Text = Field("", validation_alias=AliasChoices("name", "label"))


@record(frozen=True, config=RECORD)
class ArrServer:
    """A Radarr or Sonarr that Seerr sends approved requests to, as its settings describe it."""

    id: int
    name: Text = ""
    is_4k: Flag = Field(False, validation_alias=AliasChoices("is_4k", "is4k"))
    is_default: Flag = Field(False, validation_alias=AliasChoices("is_default", "isDefault"))
    url: str = ""  # where Seerr reaches it: scheme, host, port and base path
    # Where Seerr has it put what's requested.
    root_folder: str = Field("", validation_alias=AliasChoices("root_folder", "activeDirectory"))

    @model_validator(mode="before")
    @classmethod
    def _from_seerr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        scheme = "https" if data.get("useSsl") else "http"
        base = (data.get("baseUrl") or "").rstrip("/")
        return {
            **data,
            "url": f"{scheme}://{data['hostname']}:{int(data['port'])}{base}",
            "activeDirectory": data.get("activeDirectory") or "",
        }


@record(frozen=True, config=RECORD)
class ServerOptions:
    """A server's profiles and tags, and the tags Seerr applies by default."""

    profiles: tuple[Named, ...]
    tags: tuple[Named, ...] = ()
    default_tags: tuple[int, ...] = ()
    anime_tags: tuple[int, ...] = ()

    @model_validator(mode="before")
    @classmethod
    def _from_seerr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        server = data.get("server") or {}
        return {
            "profiles": data["profiles"],
            "tags": data.get("tags") or (),
            "default_tags": server.get("activeTags") or (),
            "anime_tags": server.get("activeAnimeTags") or (),
        }

    def tag(self, label: str) -> Named | None:
        return next((t for t in self.tags if t.name.lower() == label.lower()), None)

    def profile(self, name: str) -> Named | None:
        return next((p for p in self.profiles if p.name.lower() == name.lower()), None)


@dataclass(frozen=True)
class Routing:
    """Where Seerr should send a request instead of its defaults."""

    server_id: int
    tags: tuple[int, ...]
    profile_id: int | None = None


@record(frozen=True, config=RECORD)
class SeerrUser:
    id: int
    email: str = ""
    username: str = ""

    @model_validator(mode="before")
    @classmethod
    def _from_seerr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        return {
            "id": data["id"],
            "email": (data.get("email") or "").lower(),
            "username": data.get("displayName") or data.get("username") or "",
        }


class IssueType(enum.IntEnum):
    """Seerr's issue types, and how the digest names each."""

    VIDEO = 1
    AUDIO = 2
    SUBTITLE = 3
    OTHER = 4

    @property
    def label(self) -> str:
        return _ISSUE_LABELS[self]

    @classmethod
    def of(cls, raw: object) -> IssueType:
        """The type Seerr names; one it adds later reads as other."""
        number = int_or_none(raw)
        return cls(number) if number in {t.value for t in cls} else cls.OTHER


_ISSUE_LABELS = {
    IssueType.VIDEO: "video",
    IssueType.AUDIO: "audio",
    IssueType.SUBTITLE: "subtitles",
    IssueType.OTHER: "other",
}


@record(frozen=True, config=RECORD)
class Issue:
    """An open Seerr issue: what it's about and who raised it."""

    id: int
    kind: str  # video | audio | subtitles | other
    media_type: MediaType
    tmdb_id: int
    reporter: str
    created_at: str = ""
    season: int | None = None
    episode: int | None = None

    @model_validator(mode="before")
    @classmethod
    def _from_seerr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        media = data.get("media") or {}
        return {
            "id": data["id"],
            "kind": IssueType.of(data.get("issueType")).label,
            "media_type": media.get("mediaType"),
            "tmdb_id": int(media.get("tmdbId") or 0),
            "reporter": _user_name(data.get("createdBy") or {}),
            "created_at": data.get("createdAt") or "",
            "season": data.get("problemSeason") or None,
            "episode": data.get("problemEpisode") or None,
        }
