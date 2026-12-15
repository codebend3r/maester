"""The Seerr HTTP client and the protocol tools depend on."""

from __future__ import annotations

import json
from typing import Any, Protocol

from sparrow.clients.base import ClientError, HttpClient
from sparrow.clients.seerr.models import (
    ArrServer,
    Collection,
    Issue,
    IssueType,
    MediaDetails,
    MediaRequest,
    Quotas,
    RequestRefused,
    Results,
    Routing,
    SearchResult,
    SeerrUser,
    ServerOptions,
)
from sparrow.media import MediaType


class Seerr(Protocol):
    async def ping(self) -> None: ...
    async def search(self, query: str) -> list[SearchResult]: ...
    async def media_details(self, media_type: MediaType, tmdb_id: int) -> MediaDetails: ...
    async def collection(self, collection_id: int) -> Collection: ...
    async def create_request(
        self,
        media_type: MediaType,
        tmdb_id: int,
        *,
        as_user: int,
        is_4k: bool = False,
        seasons: list[int] | None = None,
        routing: Routing | None = None,
    ) -> MediaRequest: ...
    async def get_request(self, request_id: int) -> MediaRequest: ...
    async def list_requests(
        self, *, user_id: int | None = None, take: int = 20, filter: str = "all"
    ) -> list[MediaRequest]: ...
    async def quota(self, user_id: int) -> Quotas: ...
    async def servers(self, kind: str) -> list[ArrServer]: ...
    async def server_options(self, kind: str, server_id: int) -> ServerOptions: ...
    async def users(self) -> list[SeerrUser]: ...
    async def create_issue(
        self,
        media_id: int,
        issue_type: IssueType,
        message: str,
        *,
        as_user: int,
        season: int | None = None,
        episode: int | None = None,
    ) -> int: ...
    async def comment_issue(self, issue_id: int, message: str) -> None: ...
    async def open_issues(self, take: int = 20) -> list[Issue]: ...


class SeerrClient(HttpClient):
    service = "seerr"
    health_path = "/api/v1/status"  # open: it answers while Seerr runs, key or not

    def __init__(self, base_url: str, api_key: str, **kwargs: Any):
        super().__init__(base_url, headers={"X-Api-Key": api_key}, **kwargs)

    async def search(self, query: str) -> list[SearchResult]:
        path = "/api/v1/search"
        page = await self.get_as(Results[dict[str, Any]], path, params={"query": query, "page": 1})
        found = [r for r in page.results if r.get("mediaType") in MediaType]
        return self.parse(list[SearchResult], found, path)

    async def media_details(self, media_type: MediaType, tmdb_id: int) -> MediaDetails:
        path = f"/api/v1/{media_type}/{tmdb_id}"
        return await self.get_as(MediaDetails, path, context={"media_type": media_type})

    async def collection(self, collection_id: int) -> Collection:
        return await self.get_as(Collection, f"/api/v1/collection/{collection_id}")

    async def create_request(
        self,
        media_type: MediaType,
        tmdb_id: int,
        *,
        as_user: int,
        is_4k: bool = False,
        seasons: list[int] | None = None,
        routing: Routing | None = None,
    ) -> MediaRequest:
        body: dict[str, Any] = {"mediaType": media_type, "mediaId": tmdb_id, "is4k": is_4k}
        if media_type == MediaType.TV:
            body["seasons"] = seasons if seasons else "all"
        if routing is not None:
            body["serverId"] = routing.server_id
            body["tags"] = list(routing.tags)
            if routing.profile_id is not None:
                body["profileId"] = routing.profile_id
        path = "/api/v1/request"
        try:
            response = await self.request(
                "POST", path, json=body, headers={"X-API-User": str(as_user)}
            )
        except ClientError as exc:
            refused = RequestRefused.from_answer(exc.status or 0, _message(exc.detail))
            if refused is None:
                raise
            raise refused from exc
        raw = self._decode(response, path)
        if refused := RequestRefused.from_answer(response.status_code, raw.get("message", "")):
            raise refused
        return self.parse(MediaRequest, raw, path, method="POST")

    async def get_request(self, request_id: int) -> MediaRequest:
        return await self.get_as(MediaRequest, f"/api/v1/request/{request_id}")

    async def list_requests(
        self, *, user_id: int | None = None, take: int = 20, filter: str = "all"
    ) -> list[MediaRequest]:
        params: dict[str, Any] = {"take": take, "sort": "added", "filter": filter}
        if user_id is not None:
            params["requestedBy"] = user_id
        page = await self.get_as(Results[MediaRequest], "/api/v1/request", params=params)
        return list(page.results)

    async def quota(self, user_id: int) -> Quotas:
        return await self.get_as(Quotas, f"/api/v1/user/{user_id}/quota")

    async def servers(self, kind: str) -> list[ArrServer]:
        """Seerr's Radarr or Sonarr servers, from its settings (the API key is an admin's)."""
        return await self.get_as(list[ArrServer], f"/api/v1/settings/{kind}")

    async def server_options(self, kind: str, server_id: int) -> ServerOptions:
        return await self.get_as(ServerOptions, f"/api/v1/service/{kind}/{server_id}")

    async def users(self) -> list[SeerrUser]:
        page = await self.get_as(Results[SeerrUser], "/api/v1/user", params={"take": 500})
        return list(page.results)

    async def create_issue(
        self,
        media_id: int,
        issue_type: IssueType,
        message: str,
        *,
        as_user: int,
        season: int | None = None,
        episode: int | None = None,
    ) -> int:
        """File an issue against Seerr's media id, created by `as_user`. A show's issue can
        name the season and episode."""
        body: dict[str, Any] = {
            "issueType": issue_type,
            "message": message,
            "mediaId": media_id,
            # Not `X-API-User`, as requests use: Seerr's issue route files as `userId` for a
            # caller with MANAGE_ISSUES (sparrow's key), whatever the user's own permissions.
            "userId": as_user,
        }
        if season is not None:
            body["problemSeason"] = season
        if episode is not None:
            body["problemEpisode"] = episode
        return int((await self.post_json("/api/v1/issue", body))["id"])

    async def comment_issue(self, issue_id: int, message: str) -> None:
        await self.post_json(f"/api/v1/issue/{issue_id}/comment", {"message": message})

    async def open_issues(self, take: int = 20) -> list[Issue]:
        """Open issues, newest first."""
        page = await self.get_as(
            Results[Issue],
            "/api/v1/issue",
            params={"take": take, "sort": "added", "filter": "open"},
        )
        return list(page.results)


def _message(detail: str) -> str:
    """The sentence in a Seerr error body (`{"message": "..."}`), or the body itself."""
    try:
        return str(json.loads(detail).get("message") or detail)
    except (ValueError, AttributeError):
        return detail
