from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable, Iterable, Mapping
from dataclasses import dataclass
from functools import cache
from typing import Any, ClassVar

import httpx
from pydantic import TypeAdapter, ValidationError

DEFAULT_TIMEOUT = 15.0


class ClientError(RuntimeError):
    """An HTTP or decoding failure, with enough context to log and explain."""

    def __init__(self, service: str, method: str, path: str, status: int | None, detail: str):
        self.service, self.method, self.path, self.status = service, method, path, status
        self.detail = detail
        super().__init__(f"{service} {method} {path} failed ({status}): {detail}")


def _refusal(response: httpx.Response) -> str:
    """Why a service refused: the `message` of its JSON error body, or the body as it came.
    The body alone would be cut off, or show only its opening brace on a one-line report."""
    try:
        message = response.json()["message"]
    except (ValueError, KeyError, TypeError):  # not JSON, or not an object with a message
        message = None
    return str(message or response.text)[:300]


@cache
def _adapter(kind: Any) -> TypeAdapter[Any]:
    return TypeAdapter(kind)


def parse[T](
    kind: type[T] | Any,
    raw: Any,
    *,
    service: str,
    path: str,
    method: str = "GET",
    context: dict[str, Any] | None = None,
) -> T:
    """`raw` as `kind` (a record of `wire.py`'s, or a list of them); an answer that doesn't
    fit is a `ClientError` naming the service, never Sparrow's own error."""
    try:
        return _adapter(kind).validate_python(raw, context=context)
    except ValidationError as exc:
        detail = f"unexpected body: {exc.errors(include_url=False)[:3]}"
        raise ClientError(service, method, path, 200, detail) from exc
    # A record reading its answer by hand (`model_validator`) finds a key or type missing.
    except (AttributeError, KeyError, TypeError) as exc:
        raise ClientError(service, method, path, 200, f"unexpected body: {exc!r}") from exc


class HttpClient:
    """Base for the real clients: a base URL, fixed headers, and JSON helpers.

    Subclasses set `service` for error messages and pass their auth headers,
    and `health_path`, the cheapest route that shows the service is up (and,
    behind the client's auth, that its key still works), which `ping` reads.
    The httpx client is created lazily so constructing a client in tests or at
    import time opens no connections.
    """

    service = "http"
    health_path = "/"

    def __init__(
        self,
        base_url: str,
        headers: dict[str, str] | None = None,
        params: dict[str, str] | None = None,
        timeout: float = DEFAULT_TIMEOUT,
        transport: httpx.AsyncBaseTransport | None = None,
    ):
        self.base_url = base_url.rstrip("/")
        self._headers = headers or {}
        self._params = params or {}
        self._timeout = timeout
        self._transport = transport
        self._client: httpx.AsyncClient | None = None

    @property
    def client(self) -> httpx.AsyncClient:
        if self._client is None:
            self._client = httpx.AsyncClient(
                base_url=self.base_url,
                headers=self._headers,
                params=self._params,
                timeout=self._timeout,
                transport=self._transport,
            )
        return self._client

    async def ping(self) -> None:
        """Whether the service answers: a `ClientError` when it doesn't."""
        await self.get_json(self.health_path)

    async def aclose(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    async def request(self, method: str, path: str, **kwargs: Any) -> httpx.Response:
        try:
            response = await self.client.request(method, path, **kwargs)
        except httpx.HTTPError as exc:
            # httpx's timeouts and dropped connections often carry no text: name them instead.
            detail = str(exc) or type(exc).__name__
            raise ClientError(self.service, method, path, None, detail) from exc
        if response.is_error:
            raise ClientError(self.service, method, path, response.status_code, _refusal(response))
        return response

    async def get_json(self, path: str, **kwargs: Any) -> Any:
        return self._decode(await self.request("GET", path, **kwargs), path)

    async def get_as[T](
        self,
        kind: type[T] | Any,
        path: str,
        *,
        context: dict[str, Any] | None = None,
        **kwargs: Any,
    ) -> T:
        """A GET's answer validated as `kind`."""
        return self.parse(kind, await self.get_json(path, **kwargs), path, context=context)

    def parse[T](
        self,
        kind: type[T] | Any,
        raw: Any,
        path: str,
        *,
        method: str = "GET",
        context: dict[str, Any] | None = None,
    ) -> T:
        """Part of an answer from `path` validated as `kind`."""
        return parse(kind, raw, service=self.service, path=path, method=method, context=context)

    async def post_json(self, path: str, body: Any = None, **kwargs: Any) -> Any:
        response = await self.request("POST", path, json=body, **kwargs)
        return self._decode(response, path) if response.content else None

    async def put_json(self, path: str, body: Any = None, **kwargs: Any) -> Any:
        response = await self.request("PUT", path, json=body, **kwargs)
        return self._decode(response, path) if response.content else None

    async def delete(self, path: str, **kwargs: Any) -> None:
        await self.request("DELETE", path, **kwargs)

    def _decode(self, response: httpx.Response, path: str) -> Any:
        try:
            return response.json()
        except ValueError as exc:
            method = response.request.method
            raise ClientError(self.service, method, path, response.status_code, "not JSON") from exc


class Downable:
    """A fake that can answer the way an unreachable service would, while `down` is set."""

    service: ClassVar[str]
    down: bool = False

    def refuse_if_down(self, path: str) -> None:
        if self.down:
            raise ClientError(self.service, "GET", path, None, "connection refused")

    async def ping(self) -> None:
        self.refuse_if_down("ping")


@dataclass(frozen=True)
class Answers[K, T]:
    """What each one asked answered, and why the others couldn't."""

    answered: dict[K, T]
    unreachable: dict[K, str]  # key -> why


async def gather_each[K, T](keys: Iterable[K], call: Callable[[K], Awaitable[T]]) -> Answers[K, T]:
    """Ask for every key at once, each once. One that can't answer (`ClientError`) is named
    instead of hiding the others; anything else is a bug, and raises."""
    asked = list(dict.fromkeys(keys))
    found = await asyncio.gather(*map(call, asked), return_exceptions=True)
    answered: dict[K, T] = {}
    unreachable: dict[K, str] = {}
    for key, result in zip(asked, found, strict=True):
        if isinstance(result, ClientError):
            unreachable[key] = str(result)
        elif isinstance(result, BaseException):
            raise result
        else:
            answered[key] = result
    return Answers(answered, unreachable)


async def every_host[C, T](
    clients: Mapping[str, C], call: Callable[[C], Awaitable[T]]
) -> Answers[str, T]:
    """`gather_each` over a service's instances, by host."""
    return await gather_each(sorted(clients), lambda host: call(clients[host]))
