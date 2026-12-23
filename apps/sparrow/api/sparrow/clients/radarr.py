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


@record(frozen=True, config=RECORD)
class Collection:
    """A TMDB collection, and the root folder Radarr adds its missing movies to."""

    id: Count = 0
    title: Text = ""
    tmdb_id: Count = Field(0, validation_alias=AliasChoices("tmdb_id", "tmdbId"))
    root: Text = Field("", validation_alias=AliasChoices("root", "rootFolderPath"))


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

    async def collections(self) -> list[Collection]:
        return await self.get_as(list[Collection], self.api_path("collection"))

    async def put_collection_root(self, collection_id: int, root: str) -> None:
        """Have Radarr add a collection's missing movies to another root folder."""
        path = self.api_path(f"collection/{collection_id}")
        saved = await self.get_json(path)
        await self.put_json(path, {**saved, "rootFolderPath": root})

    async def find_id(self, details: MediaDetails) -> int | None:
        """The movie's id here, by its TMDB id; None when this Radarr hasn't it."""
        movie = await self.movie_by_tmdb(details.tmdb_id)
        return movie.id if movie else None


@dataclass
class FakeRadarrClient(FakeArr):
    service: ClassVar[ArrService] = "radarr"

    roots: list[RootFolder] = field(default_factory=lambda: roomy("/Movies"))
    movie_list: list[Movie] = field(default_factory=list)
    collection_list: list[Collection] = field(default_factory=list)
    rerooted: list[tuple[int, str]] = field(default_factory=list)  # (collection id, new root)

    async def movies(self) -> list[Movie]:
        return list(self.movie_list)

    async def collections(self) -> list[Collection]:
        return list(self.collection_list)

    async def put_collection_root(self, collection_id: int, root: str) -> None:
        self.rerooted.append((collection_id, root))

    async def movie_by_tmdb(self, tmdb_id: int) -> Movie | None:
        return next((m for m in self.movie_list if m.tmdb_id == tmdb_id), None)

    async def find_id(self, details: MediaDetails) -> int | None:
        movie = await self.movie_by_tmdb(details.tmdb_id)
        return movie.id if movie else None
