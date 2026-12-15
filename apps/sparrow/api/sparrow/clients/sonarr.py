from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import datetime
from typing import TYPE_CHECKING, Any, ClassVar, Protocol

from pydantic import AliasChoices, Field, model_validator
from pydantic.dataclasses import dataclass as record

from sparrow.clients.arr import Arr, ArrClient, FakeArr, roomy
from sparrow.clients.arr_records import ArrService, RootFolder
from sparrow.clients.wire import RECORD, Count, Flag, MaybeSet, Text

if TYPE_CHECKING:
    from sparrow.clients.seerr import MediaDetails


@record(frozen=True, config=RECORD)
class Series:
    id: Count = 0
    title: Text = ""
    tvdb_id: Count = Field(0, validation_alias=AliasChoices("tvdb_id", "tvdbId"))
    year: int | None = None
    path: Text = ""
    monitored: Flag = False
    # "standard" | "anime" | "daily"
    series_type: str = Field("standard", validation_alias=AliasChoices("series_type", "seriesType"))
    season_numbers: tuple[int, ...] = ()

    @model_validator(mode="before")
    @classmethod
    def _from_sonarr(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        return {
            **data,
            "seriesType": data.get("seriesType") or "standard",
            "season_numbers": tuple(int(s["seasonNumber"]) for s in data.get("seasons") or []),
        }


@record(frozen=True, config=RECORD)
class Episode:
    id: int
    series_id: Count = Field(0, validation_alias=AliasChoices("series_id", "seriesId"))
    season: Count = Field(0, validation_alias=AliasChoices("season", "seasonNumber"))
    number: Count = Field(0, validation_alias=AliasChoices("number", "episodeNumber"))
    title: Text = ""
    has_file: Flag = Field(False, validation_alias=AliasChoices("has_file", "hasFile"))
    file_id: MaybeSet = Field(None, validation_alias=AliasChoices("file_id", "episodeFileId"))
    monitored: Flag = False
    # When it first aired; None when not yet known.
    aired: datetime | None = Field(None, validation_alias=AliasChoices("aired", "airDateUtc"))


class Sonarr(Arr, Protocol):
    async def series(self) -> list[Series]: ...
    async def series_by_tvdb(self, tvdb_id: int) -> Series | None: ...
    async def episodes(self, series_id: int) -> list[Episode]: ...
    async def follow(self, series_id: int) -> None: ...


class SonarrClient(ArrClient):
    service = "sonarr"

    async def series(self) -> list[Series]:
        return await self.get_as(list[Series], self.api_path("series"))

    async def series_by_tvdb(self, tvdb_id: int) -> Series | None:
        rows = await self.get_as(list[Series], self.api_path("series"), params={"tvdbId": tvdb_id})
        return rows[0] if rows else None

    async def episodes(self, series_id: int) -> list[Episode]:
        return await self.get_as(
            list[Episode], self.api_path("episode"), params={"seriesId": series_id}
        )

    async def find_id(self, details: MediaDetails) -> int | None:
        """The series' id here, by its TVDB id; None when this Sonarr hasn't it (or Seerr
        knows no TVDB id to ask by)."""
        if details.tvdb_id is None:
            return None
        series = await self.series_by_tvdb(details.tvdb_id)
        return series.id if series else None

    async def follow(self, series_id: int) -> None:
        """Monitor the show and every season Sonarr learns of from now on."""
        raw = await self.get_json(self.api_path(f"series/{series_id}"))
        raw["monitored"] = True
        raw["monitorNewItems"] = "all"
        await self.put_json(self.api_path(f"series/{series_id}"), raw)


@dataclass
class FakeSonarrClient(FakeArr):
    service: ClassVar[ArrService] = "sonarr"

    roots: list[RootFolder] = field(default_factory=lambda: roomy("/TV"))
    series_list: list[Series] = field(default_factory=list)
    episode_list: list[Episode] = field(default_factory=list)
    followed: list[int] = field(default_factory=list)

    async def series(self) -> list[Series]:
        return list(self.series_list)

    async def series_by_tvdb(self, tvdb_id: int) -> Series | None:
        return next((s for s in self.series_list if s.tvdb_id == tvdb_id), None)

    async def episodes(self, series_id: int) -> list[Episode]:
        return [e for e in self.episode_list if e.series_id == series_id]

    async def find_id(self, details: MediaDetails) -> int | None:
        if details.tvdb_id is None:
            return None
        series = await self.series_by_tvdb(details.tvdb_id)
        return series.id if series else None

    async def follow(self, series_id: int) -> None:
        self.followed.append(series_id)
        self.series_list = [
            replace(s, monitored=True) if s.id == series_id else s for s in self.series_list
        ]
