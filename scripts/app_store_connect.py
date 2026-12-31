"""App Store Connect's API, as `testflight_friends.py` calls it: a signed call and how it fails."""

import base64
import http.client
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from typing import Any

API = "https://api.appstoreconnect.apple.com/v1"
# Apple refuses a token that lives over 20 minutes, so each request signs its own.
TOKEN_LIFE = 10 * 60
REQUEST_LIMIT = 60
POLL_EVERY = 30

# One App Store Connect call: the method, the path after `/v1/`, and the body it sends.
Call = Callable[[str, str, dict[str, Any] | None], dict[str, Any]]


class AppleError(RuntimeError):
    """App Store Connect refused a call, or cannot do what was asked of it."""


class AppleUnavailable(AppleError):
    """App Store Connect did not answer, which a later try may not meet."""


def base64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def raw_signature(der: bytes) -> bytes:
    """The 64 bytes a token carries, out of the DER sequence of two integers openssl writes."""
    numbers = []
    rest = der[2:]
    while rest:
        length = rest[1]
        numbers.append(int.from_bytes(rest[2 : 2 + length]).to_bytes(32))
        rest = rest[2 + length :]
    return b"".join(numbers)


def token(*, key: str, key_id: str, issuer: str, now: int) -> str:
    header = {"alg": "ES256", "kid": key_id, "typ": "JWT"}
    claims = {"iss": issuer, "iat": now, "exp": now + TOKEN_LIFE, "aud": "appstoreconnect-v1"}
    signed = ".".join(base64url(json.dumps(part).encode()) for part in (header, claims))
    # openssl reads the key from a file alone; this one is the user's only and goes with the block.
    with tempfile.NamedTemporaryFile("w", suffix=".p8") as key_file:
        key_file.write(key.strip() + "\n")
        key_file.flush()
        der = subprocess.run(
            ["openssl", "dgst", "-sha256", "-sign", key_file.name],
            input=signed.encode(),
            capture_output=True,
            check=True,
        ).stdout
    return f"{signed}.{base64url(raw_signature(der))}"


def refusal(error: urllib.error.HTTPError) -> str:
    """Why Apple refused a call, in its own words."""
    text = error.read().decode(errors="replace")
    try:
        return "; ".join(reason["detail"] for reason in json.loads(text)["errors"])
    except (ValueError, KeyError, TypeError):
        return text[:500]


def connect(*, key: str, key_id: str, issuer: str) -> Call:
    def call(method: str, path: str, body: dict[str, Any] | None) -> dict[str, Any]:
        bearer = token(key=key, key_id=key_id, issuer=issuer, now=int(time.time()))
        request = urllib.request.Request(
            f"{API}/{path}",
            method=method,
            data=None if body is None else json.dumps(body).encode(),
            headers={"Authorization": f"Bearer {bearer}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=REQUEST_LIMIT) as response:
                answer = response.read()
        except urllib.error.HTTPError as error:
            kind = AppleUnavailable if error.code >= 500 or error.code == 429 else AppleError
            raise kind(f"{method} {path}: {error.code} {refusal(error)}") from error
        # A connection dropped before or midway through the answer is no URLError.
        except (OSError, http.client.HTTPException) as error:
            raise AppleUnavailable(f"{method} {path}: {error}") from error
        return json.loads(answer) if answer else {}

    return call


def connect_from_environment() -> Call:
    """Connects with the secrets `testflight-release.yml` uploads with: ASC_KEY (the text of an API
    key's .p8), ASC_KEY_ID and ASC_KEY_ISSUER_ID."""
    names = ("ASC_KEY", "ASC_KEY_ID", "ASC_KEY_ISSUER_ID")
    if missing := [name for name in names if not os.environ.get(name)]:
        sys.exit(f"Set {', '.join(missing)} first.")
    key, key_id, issuer = (os.environ[name] for name in names)
    return connect(key=key, key_id=key_id, issuer=issuer)


def get(call: Call, path: str, params: dict[str, str]) -> dict[str, Any]:
    return call("GET", f"{path}?{urllib.parse.urlencode(params)}", None)


def poll[Answer](ask: Callable[[], Answer | None], *, limit: int, failure: str) -> Answer:
    """What Apple answers once it has an answer, or `failure` after `limit` seconds without one."""
    for _ in range(limit // POLL_EVERY):
        try:
            answer = ask()
        except AppleUnavailable as error:
            print(f"Trying again: {error}", flush=True)
            answer = None
        if answer is not None:
            return answer
        time.sleep(POLL_EVERY)
    raise AppleError(f"{failure} after {limit // 60} minutes")
