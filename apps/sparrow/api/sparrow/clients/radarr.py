from __future__ import annotations

from dataclasses import dataclass, field
from typing import TYPE_CHECKING, ClassVar, Protocol

from pydantic import AliasChoices, AliasPath, Field
from pydantic.dataclasses import dataclass as record

from sparrow.clients.arr import Arr, ArrClient, FakeArr, roomy
from sparrow.clients.arr_records import ArrService, RootFolder
from sparrow.clients.wire import RECORD, Count, Flag, Text

if TYPE_CHECKING:
    from sparrow.clients.seerr import MediaDetails


@record(frozen=True, config=RECORD)
class Movie:
    id: Count = 0
    title: Text = ""
    tmdb_id: Count = Field(0, validation_alias=AliasChoices("tmdb_id", "tmdbId"))
    year: int | None = None
    path: Text = ""
    monitored: Flag = False
    has_file: Flag = Field(False, validation_alias=AliasChoices("has_file", "hasFile"))
    file_id: int | None = Field(
        None, validation_alias=AliasChoices("file_id", AliasPath("movieFile", "id"))
    )


class Radarr(Arr, Protocol):
    async def movies(self) -> list[Movie]: ...
    async def movie_by_tmdb(self, tmdb_id: int) -> Movie | None: ...


class RadarrClient(ArrClient):
    service = "radarr"

    async def movies(self) -> list[Movie]:
        return await self.get_as(list[Movie], self.api_path("movie"))

    async def movie_by_tmdb(self, tmdb_id: int) -> Movie | None:
        rows = await self.get_as(list[Movie], self.api_path("movie"), params={"tmdbId": tmdb_id})
        return rows[0] if rows else None

    async def find_id(self, details: MediaDetails) -> int | None:
        """The movie's id here, by its TMDB id; None when this Radarr hasn't it."""
        movie = await self.movie_by_tmdb(details.tmdb_id)
        return movie.id if movie else None


@dataclass
class FakeRadarrClient(FakeArr):
    service: ClassVar[ArrService] = "radarr"

    roots: list[RootFolder] = field(default_factory=lambda: roomy("/Movies"))
    movie_list: list[Movie] = field(default_factory=list)

    async def movies(self) -> list[Movie]:
        return list(self.movie_list)

    async def movie_by_tmdb(self, tmdb_id: int) -> Movie | None:
        return next((m for m in self.movie_list if m.tmdb_id == tmdb_id), None)

    async def find_id(self, details: MediaDetails) -> int | None:
        movie = await self.movie_by_tmdb(details.tmdb_id)
        return movie.id if movie else None
