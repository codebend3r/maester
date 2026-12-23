"""Which library a requested title belongs in, and the folder it lands in there.

The library roots and the rules are the same as the `sonarr-requests-to-library`
and `radarr-requests-to-library` skills'. Change one, change the other.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Literal

from sparrow.clients.arr_records import ArrService, ArrTitle

TvKind = Literal["tv", "anime", "mini", "sitcom", "documentary", "animation", "kids"]
MovieKind = Literal["movie", "documentary", "family", "anime"]


@dataclass(frozen=True)
class Destination:
    root: str
    lettered: bool  # files each title under a letter folder


# The library roots, as the instance sees them; Seerr's Requests folder is only the staging area.
TV_DESTINATIONS: dict[TvKind, Destination] = {
    "tv": Destination("/Vermithor/TV", lettered=True),
    "anime": Destination("/Vermithor/Anime Shows", lettered=True),
    "mini": Destination("/Vermithor/Mini-Series", lettered=False),
    "sitcom": Destination("/Syrax/Sitcoms", lettered=False),
    "documentary": Destination("/Meleys/Documentary Shows", lettered=False),
    "animation": Destination("/Balerion/Animation Shows", lettered=False),
    "kids": Destination("/Balerion/Kid Shows", lettered=False),
}

MOVIE_DESTINATIONS: dict[MovieKind, Destination] = {
    "movie": Destination("/Meleys/Movies", lettered=True),
    "documentary": Destination("/Vermithor/Documentaries", lettered=False),
    "family": Destination("/Meleys/Family Movies", lettered=True),
    "anime": Destination("/Meleys/Anime-Superhero Movies", lettered=False),
}

SITCOM_MAX_MINUTES = 35
NOT_SITCOM_GENRES = ("Action", "Adventure", "Crime", "Thriller")


@dataclass(frozen=True)
class Item:
    """One series, movie or artist, read the same way for every kind of arr."""

    id: int
    title: str
    path: str
    monitored: bool
    file_count: int  # a movie's file, a series' episode files, an artist's track files
    genres: tuple[str, ...] = ()
    anime_type: bool = False  # Sonarr's series type is anime
    runtime: int = 0  # minutes
    overview: str = ""
    collection_tmdb_id: int | None = None  # the collection a movie is in
    record: dict[str, Any] | None = None  # the arr's own, sent back when the path changes

    @classmethod
    def of(cls, title: ArrTitle) -> Item:
        raw = title.raw
        genres = raw.get("genres")
        runtime = raw.get("runtime")
        overview = raw.get("overview")
        collection = raw.get("collection")
        return cls(
            id=title.id,
            title=title.title,
            path=title.path,
            monitored=raw.get("monitored") is True,
            file_count=title.have,
            genres=tuple(g for g in genres if isinstance(g, str))
            if isinstance(genres, list)
            else (),
            anime_type=raw.get("seriesType") == "anime",
            runtime=runtime if isinstance(runtime, int | float) else 0,
            overview=overview if isinstance(overview, str) else "",
            collection_tmdb_id=collection.get("tmdbId") if isinstance(collection, dict) else None,
            record=raw,
        )


def _sitcom(item: Item) -> bool:
    return (
        "Comedy" in item.genres
        and 1 <= item.runtime <= SITCOM_MAX_MINUTES
        and not any(g in item.genres for g in NOT_SITCOM_GENRES)
    )


def tv_candidates(item: Item) -> list[TvKind]:
    """Every kind a show fits, in the order the library's rules rank them; `tv` is the
    fallback and never competes."""
    documentary = "Documentary" in item.genres
    matches: list[tuple[TvKind, bool]] = [
        ("anime", (item.anime_type or "Anime" in item.genres) and not documentary),
        ("kids", "Children" in item.genres),
        ("documentary", documentary),
        ("animation", "Animation" in item.genres),
        ("mini", "Mini-Series" in item.genres),
        ("sitcom", _sitcom(item)),
    ]
    return [kind for kind, fits in matches if fits]


def movie_candidates(item: Item) -> list[MovieKind]:
    matches: list[tuple[MovieKind, bool]] = [
        ("documentary", "Documentary" in item.genres),
        ("family", "Family" in item.genres),
        ("anime", "Animation" in item.genres),
    ]
    return [kind for kind, fits in matches if fits]


def first_movie_kind(item: Item) -> MovieKind:
    """A movie is a documentary only when that is its first genre; as a later genre it is
    a docudrama and stays a movie."""
    return "documentary" if item.genres[:1] == ("Documentary",) else "movie"


def first_tv_kind(item: Item) -> TvKind:
    return next(iter(tv_candidates(item)), "tv")


ARTICLE = re.compile(r"^(the|a|an) ", re.IGNORECASE)


def base_of(path: str) -> str:
    return path.rstrip("/").split("/")[-1]


def parent_of(path: str) -> str:
    return "/".join(path.rstrip("/").split("/")[:-1])


def is_under(path: str, root: str) -> bool:
    return path.rstrip("/").startswith(f"{root.rstrip('/')}/")


def letter_of(folder: str) -> str:
    """The letter folder a library files a title under: the first letter, a digit as `#`."""
    first = folder[:1].upper()
    return first if "A" <= first <= "Z" else "#"


def destination_path(service: ArrService, item: Item, destination: Destination) -> str:
    """Where a title lands: its own folder name under the root, inside a letter folder when
    the root is lettered. A show's sort name skips its leading article."""
    folder = base_of(item.path)
    if not destination.lettered:
        return f"{destination.root}/{folder}"
    sort_name = ARTICLE.sub("", folder) if service == "sonarr" else folder
    return f"{destination.root}/{letter_of(sort_name)}/{folder}"
