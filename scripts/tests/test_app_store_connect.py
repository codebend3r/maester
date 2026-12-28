"""How `app_store_connect.py` signs its calls and reads Apple's refusals."""

import base64
import http.client
import io
import json
import subprocess
import urllib.error
import urllib.request
from email.message import Message
from pathlib import Path

import pytest

import app_store_connect
from app_store_connect import AppleError, AppleUnavailable, connect, token


@pytest.mark.parametrize(
    ("status", "kind"),
    [(409, AppleError), (429, AppleUnavailable), (503, AppleUnavailable)],
)
def test_a_refusal_says_why_and_whether_to_try_again(
    monkeypatch: pytest.MonkeyPatch, status: int, kind: type[AppleError]
):
    def refuse(request: urllib.request.Request, timeout: float):
        why = json.dumps({"errors": [{"detail": "Apple's own words"}]}).encode()
        raise urllib.error.HTTPError(request.full_url, status, "", Message(), io.BytesIO(why))

    monkeypatch.setattr(app_store_connect, "token", lambda **_: "signed")
    monkeypatch.setattr(urllib.request, "urlopen", refuse)
    with pytest.raises(AppleError, match=f"POST builds: {status} Apple's own words") as refused:
        connect(key="key", key_id="KEY", issuer="ISSUER")("POST", "builds", {})
    assert refused.type is kind


@pytest.mark.parametrize(
    "dropped",
    [
        urllib.error.URLError("no route"),
        TimeoutError("timed out"),
        http.client.RemoteDisconnected("closed without an answer"),
        http.client.IncompleteRead(b"{"),
    ],
)
def test_a_dropped_connection_is_an_outage(monkeypatch: pytest.MonkeyPatch, dropped: Exception):
    def drop(request: urllib.request.Request, timeout: float):
        raise dropped

    monkeypatch.setattr(app_store_connect, "token", lambda **_: "signed")
    monkeypatch.setattr(urllib.request, "urlopen", drop)
    with pytest.raises(AppleUnavailable, match="GET builds"):
        connect(key="key", key_id="KEY", issuer="ISSUER")("GET", "builds", None)


def decoded(part: str) -> bytes:
    return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))


def der_integer(number: bytes) -> bytes:
    signed = int.from_bytes(number)
    body = signed.to_bytes(signed.bit_length() // 8 + 1)
    return bytes([2, len(body)]) + body


def test_the_token_is_signed_as_apple_reads_it(tmp_path: Path):
    key, public, signature = (tmp_path / name for name in ("key.p8", "public.pem", "signature"))
    made = ["openssl", "genpkey", "-algorithm", "EC", "-pkeyopt", "ec_paramgen_curve:P-256"]
    subprocess.run([*made, "-out", key], check=True, capture_output=True)
    subprocess.run(["openssl", "pkey", "-in", key, "-pubout", "-out", public], check=True)
    # A signature's numbers are now and then a byte short, so one try could miss a wrong padding.
    for now in range(40):
        made_token = token(key=key.read_text(), key_id="KEY", issuer="ISSUER", now=now)
        header, claims, raw = made_token.split(".")
        assert json.loads(decoded(header)) == {"alg": "ES256", "kid": "KEY", "typ": "JWT"}
        assert json.loads(decoded(claims))["exp"] - now <= 20 * 60
        assert len(decoded(raw)) == 64
        numbers = der_integer(decoded(raw)[:32]) + der_integer(decoded(raw)[32:])
        signature.write_bytes(bytes([0x30, len(numbers)]) + numbers)
        subprocess.run(
            ["openssl", "dgst", "-sha256", "-verify", public, "-signature", signature],
            input=f"{header}.{claims}".encode(),
            check=True,
            capture_output=True,
        )
