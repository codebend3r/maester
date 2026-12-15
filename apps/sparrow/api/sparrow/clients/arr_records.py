"""What the arrs answer with: queue, files, history, folders and disks, and each title
in a library with the filters and setup around it. Sonarr and Radarr speak v3, Lidarr v1.

Each record reads the arr's own answer through pydantic (`wire.py`); `ArrTitle` also
needs the profile and tag names the client read beside it, passed as `context`.
"""

from __future__ import annotations

from dataclasses import field
from typing import Any, Literal

from pydantic import AliasChoices, AliasPath, Field, ValidationInfo, model_validator
from pydantic.dataclasses import dataclass

from sparrow.clients.wire import RECORD, Count, MaybeQuality, Quality, Text

ArrService = Literal["radarr", "sonarr", "lidarr"]
ARR_SERVICES: tuple[ArrService, ...] = ("radarr", "sonarr", "lidarr")

# A queue record's or a file's title, by whichever id the arr keyed it.
MEDIA_ID = AliasChoices("media_id", "movieId", "seriesId")


@dataclass(frozen=True, config=RECORD)
class QueueItem:
    id: int
    title: Text = ""
    status: Text = ""
    size_bytes: Count = Field(0, validation_alias=AliasChoices("size_bytes", "size"))
    size_left_bytes: Count = Field(0, validation_alias=AliasChoices("size_left_bytes", "sizeleft"))
    time_left: str | None = Field(None, validation_alias=AliasChoices("time_left", "timeleft"))
    error_messages: tuple[str, ...] = ()
    download_id: str | None = Field(
        None, validation_alias=AliasChoices("download_id", "downloadId")
    )
    media_id: Count = Field(0, validation_alias=MEDIA_ID)  # movieId or seriesId
    # The arr's verdict on the download: "ok", "warning" (stalled, blocked) or "error".
    tracked_status: str = Field(
        "ok", validation_alias=AliasChoices("tracked_status", "trackedDownloadStatus")
    )
    # Sonarr: the episode this record is for.
    episode_id: int | None = Field(None, validation_alias=AliasChoices("episode_id", "episodeId"))
    # What it's a download of, as people name it: "Dune (2021)", "The Bear S02E07".
    media_title: str = ""

    @property
    def label(self) -> str:
        return self.media_title or self.title

    @property
    def percent(self) -> float:
        if not self.size_bytes:
            return 0.0
        return round(100 * (1 - self.size_left_bytes / self.size_bytes), 1)

    @model_validator(mode="before")
    @classmethod
    def _from_arr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        messages = (
            data.get("errorMessage"),
            *(m for sm in data.get("statusMessages") or [] for m in sm.get("messages") or []),
        )
        return {
            **data,
            "error_messages": tuple(text for text in messages if text),
            "media_title": _queued_title(data),
            "tracked_status": data.get("trackedDownloadStatus") or "ok",
        }


def _queued_title(raw: dict[str, Any]) -> str:
    """The movie or episode a queue record is for, when the arr included it."""
    media = raw.get("movie") or raw.get("series") or {}
    if not media.get("title"):
        return ""
    title = f"{media['title']} ({media['year']})" if media.get("year") else media["title"]
    episode = raw.get("episode") or {}
    if episode.get("seasonNumber") is not None and episode.get("episodeNumber") is not None:
        return f"{title} S{int(episode['seasonNumber']):02d}E{int(episode['episodeNumber']):02d}"
    return title


@dataclass(frozen=True, config=RECORD)
class RootFolder:
    """Where an arr puts media; free and total space as it read them, when it did."""

    path: Text = ""
    free_bytes: int | None = Field(None, validation_alias=AliasChoices("free_bytes", "freeSpace"))
    # A total of zero is one the arr couldn't read.
    total_bytes: int | None = Field(
        None, validation_alias=AliasChoices("total_bytes", "totalSpace")
    )

    @model_validator(mode="before")
    @classmethod
    def _from_arr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        return {**data, "totalSpace": data.get("totalSpace") or None}


@dataclass(frozen=True, config=RECORD)
class DiskSpace:
    """A disk mounted in the arr's container."""

    path: str
    free_bytes: Count = Field(0, validation_alias=AliasChoices("free_bytes", "freeSpace"))
    total_bytes: Count = Field(0, validation_alias=AliasChoices("total_bytes", "totalSpace"))

    @property
    def used_percent(self) -> float:
        return round(100 * (1 - self.free_bytes / self.total_bytes), 1) if self.total_bytes else 0.0


def _audio_languages(info: Any) -> tuple[str, ...] | None:
    """Audio track languages as the arr read them ("eng", "jpn"; older Sonarr writes
    "English"); None until the arr has analyzed the file."""
    if not info:
        return None
    return tuple(t.strip() for t in (info.get("audioLanguages") or "").split("/") if t.strip())


@dataclass(frozen=True, config=RECORD)
class MediaFile:
    id: int
    path: Text = ""
    size_bytes: Count = Field(0, validation_alias=AliasChoices("size_bytes", "size"))
    quality: Quality = ""
    release_group: str | None = Field(
        None, validation_alias=AliasChoices("release_group", "releaseGroup")
    )
    media_id: Count = Field(0, validation_alias=MEDIA_ID)
    # Episode files only.
    season: int | None = Field(None, validation_alias=AliasChoices("season", "seasonNumber"))
    audio_languages: tuple[str, ...] | None = None

    @model_validator(mode="before")
    @classmethod
    def _from_arr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        return {**data, "audio_languages": _audio_languages(data.get("mediaInfo"))}


@dataclass(frozen=True, config=RECORD)
class HistoryEvent:
    id: int  # what `mark_failed` takes to blocklist the grabbed release
    # "grabbed", "downloadFailed", "downloadFolderImported", ...
    event_type: Text = Field("", validation_alias=AliasChoices("event_type", "eventType"))
    source_title: Text = Field("", validation_alias=AliasChoices("source_title", "sourceTitle"))
    date: Text = ""
    download_id: str | None = Field(
        None, validation_alias=AliasChoices("download_id", "downloadId")
    )
    # Why, for failures; empty otherwise.
    message: Text = Field(
        "", validation_alias=AliasChoices("message", AliasPath("data", "message"))
    )
    # For an import: the movie or episode file it made.
    file_id: int | None = Field(
        None, validation_alias=AliasChoices("file_id", AliasPath("data", "fileId"))
    )
    # Sonarr: which episode the event is about.
    episode_id: int | None = Field(None, validation_alias=AliasChoices("episode_id", "episodeId"))
    # For a grab: where it came from.
    indexer: Text = Field(
        "", validation_alias=AliasChoices("indexer", AliasPath("data", "indexer"))
    )
    # For a deleted file: why ("Upgrade", "Manual", "MissingFromDisk").
    reason: Text = Field("", validation_alias=AliasChoices("reason", AliasPath("data", "reason")))
    quality: Quality = ""
    release_group: Text = Field(
        "", validation_alias=AliasChoices("release_group", AliasPath("data", "releaseGroup"))
    )

    @model_validator(mode="before")
    @classmethod
    def _from_arr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        file_id = (data.get("data") or {}).get("fileId")
        return {**data, "data": {**(data.get("data") or {}), "fileId": file_id or None}}


@dataclass(frozen=True, config=RECORD)
class ArrTitle:
    """A movie, series or artist, with what is on disk of it: a movie's one file, a
    series' episodes or an artist's tracks (`have` of `want`)."""

    id: int
    title: str
    year: int | None
    path: str
    monitored: bool
    status: str
    added: str | None
    size_bytes: int
    have: int
    want: int
    profile: str | None
    tags: tuple[str, ...]
    quality: str | None  # a movie file's
    release: str | None  # a movie's release date, a series' first airing (YYYY-MM-DD)
    # The arr's own record, which the admin's saved custom filters are read against.
    raw: dict[str, Any] = field(default_factory=dict, compare=False, repr=False)

    @property
    def folder(self) -> str:
        return self.path.rstrip("/").rsplit("/", 1)[-1]

    @model_validator(mode="before")
    @classmethod
    def _from_arr(cls, data: Any, info: ValidationInfo) -> Any:
        """An arr's record, read with the `service`, `profiles` and `tags` in `context`."""
        if not isinstance(data, dict):
            return data
        context = info.context or {}
        service: ArrService = context["service"]
        profiles: dict[int, str] = context.get("profiles") or {}
        tags: dict[int, str] = context.get("tags") or {}
        stats = data.get("statistics") or {}
        have, want = _counts(service, data, stats)
        release = (
            data.get("digitalRelease") or data.get("physicalRelease") or data.get("inCinemas")
            if service == "radarr"
            else data.get("firstAired")
        )
        return {
            "id": data["id"],
            "title": data.get("title") or data.get("artistName") or "",
            "year": data.get("year") or None,
            "path": data.get("path") or "",
            "monitored": bool(data.get("monitored")),
            "status": data.get("status") or "",
            "added": (data.get("added") or "")[:10] or None,
            "size_bytes": int(data.get("sizeOnDisk") or stats.get("sizeOnDisk") or 0),
            "have": have,
            "want": want,
            "profile": profiles.get(data.get("qualityProfileId") or 0),
            "tags": tuple(tags[t] for t in data.get("tags") or [] if t in tags),
            "quality": _quality_of((data.get("movieFile") or {}).get("quality")),
            "release": release[:10] if release else None,
            "raw": data,
        }


def _quality_of(value: Any) -> str | None:
    return ((value or {}).get("quality") or {}).get("name")


def _counts(service: ArrService, raw: dict[str, Any], stats: dict[str, Any]) -> tuple[int, int]:
    if service == "radarr":
        return (1 if raw.get("hasFile") else 0), 1
    if service == "sonarr":
        return int(stats.get("episodeFileCount") or 0), int(stats.get("episodeCount") or 0)
    return int(stats.get("trackFileCount") or 0), int(stats.get("trackCount") or 0)


@dataclass(frozen=True, config=RECORD)
class CustomFilter:
    """A filter the admin saved in the arr's UI: every rule must hold for a title to show.
    Each rule is the UI's own `{key, value, type}`, read against the title's record."""

    label: Text = ""
    # The list it was saved on: movieIndex, series, artistIndex...
    kind: Text = Field("", validation_alias=AliasChoices("kind", "type"))
    rules: tuple[dict[str, Any], ...] = Field((), validation_alias=AliasChoices("rules", "filters"))

    @model_validator(mode="before")
    @classmethod
    def _from_arr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        return {**data, "filters": data.get("filters") or ()}


@dataclass(frozen=True, config=RECORD)
class Setup:
    """How an arr is set up and how it is doing."""

    version: str
    root_folders: tuple[RootFolder, ...]
    filters: tuple[CustomFilter, ...]
    tags: tuple[str, ...]
    profiles: tuple[str, ...]
    disks: tuple[DiskSpace, ...]
    health: tuple[str, ...]  # "error: Multiple root folders are missing: ..."
    queued: int


@dataclass(frozen=True, config=RECORD)
class HistoryRow:
    when: str
    event: str  # the arr's own event type: grabbed, downloadFolderImported...
    title: str  # what it is about: "Dune (2021)", "The Bear S02E07", "Adele: 30"
    release: str
    quality: MaybeQuality
    why: str | list[Any] | None  # an arr may give its status messages instead of a reason

    @model_validator(mode="before")
    @classmethod
    def _from_arr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        detail = data.get("data") or {}
        return {
            "when": data.get("date") or "",
            "event": data.get("eventType") or "",
            "title": _history_title(data),
            "release": data.get("sourceTitle") or "",
            "quality": data.get("quality"),
            "why": detail.get("message")
            or detail.get("reason")
            or detail.get("statusMessages")
            or None,
        }


def _history_title(raw: dict[str, Any]) -> str:
    if movie := raw.get("movie"):
        return f"{movie['title']} ({movie['year']})" if movie.get("year") else movie["title"]
    if series := raw.get("series"):
        episode = raw.get("episode") or {}
        if episode.get("seasonNumber") is None or episode.get("episodeNumber") is None:
            return series["title"]
        return f"{series['title']} S{episode['seasonNumber']:02d}E{episode['episodeNumber']:02d}"
    if artist := raw.get("artist"):
        album = (raw.get("album") or {}).get("title")
        return f"{artist['artistName']}: {album}" if album else artist["artistName"]
    return raw.get("sourceTitle") or ""
