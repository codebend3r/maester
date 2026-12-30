"""Codemagic's side of scripts/macs.py: a part on one of its Macs, which is a build of its API, and
the copy of a pull request's build it is lent, since it has no token of GitHub's to download one."""

import http.client
import json
import os
import shutil
import tarfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any

from mac_parts import (
    DESKTOP_RELEASE,
    TESTFLIGHT,
    Look,
    PartFailed,
    Phase,
    handoff,
    temp,
    tested_builds,
    workflow_id,
)

API = "https://codemagic.io/api/v3"
APP = "6b33b951a7cb5497791a001e"
# The variable group that turns the Nx remote cache on in a build, once Codemagic has it.
CACHE_GROUP = "nx-cache"
# The variable group that holds a release's keys. Only a release asks for it, so no pull request's
# build and no suite ever sees one.
KEY_GROUPS = {DESKTOP_RELEASE: "mac-signing", TESTFLIGHT: "app-store-connect"}
ENDED = {"finished", "failed", "canceled", "timeout", "skipped"}
# A build that has no Mac yet.
IN_LINE = {"initializing", "queued", "waiting"}
RETRY_WAIT = 20
REQUEST_LIMIT = 60
UPLOAD_LIMIT = 600
TRIES = 6


def call(method: str, path: str, body: dict[str, Any] | None = None) -> dict[str, Any]:
    """One call to Codemagic's API. A read that gets no answer is tried again. A write is only when
    Codemagic turned it away as one too many (429): any other may have started a build."""
    request = urllib.request.Request(
        f"{API}/{path}",
        method=method,
        data=None if body is None else json.dumps(body).encode(),
        headers={
            "x-auth-token": os.environ["CODEMAGIC_API_TOKEN"],
            "content-type": "application/json",
        },
    )
    is_read = method == "GET"
    for left in reversed(range(TRIES)):
        try:
            with urllib.request.urlopen(request, timeout=REQUEST_LIMIT) as answer:
                return json.loads(answer.read() or b"{}")
        except urllib.error.HTTPError as error:
            if error.code == 402:
                raise PartFailed(
                    "Codemagic has no build minutes left. The free ones come back on the 1st;"
                    " turn billing on in Codemagic to go on now, then run this job again"
                ) from error
            # A build just started is not found for a moment.
            is_passing = error.code == 429 or (is_read and (error.code >= 500 or error.code == 404))
            if left == 0 or not is_passing:
                raise PartFailed(f"Codemagic answered {error.code} to {method} {path}") from error
        except (OSError, http.client.HTTPException, json.JSONDecodeError) as error:
            if left == 0 or not is_read:
                raise PartFailed(f"Codemagic did not answer {method} {path}: {error}") from error
        time.sleep(RETRY_WAIT)
    raise AssertionError("unreachable")


def groups_for(part: str) -> list[str]:
    """The variable groups a part's build gets: Nx's remote cache, and a release's own keys."""
    listed = call("GET", f"apps/{APP}/variable-groups?page_size=100")["data"]
    held = {group["name"] for group in listed}
    keys = KEY_GROUPS.get(os.environ["WORKFLOW"])
    if keys and keys not in held:
        raise PartFailed(f"Codemagic has no {keys} variable group, which holds this release's keys")
    if CACHE_GROUP not in held:
        print(f"::warning::Codemagic has no {CACHE_GROUP} variable group: {part} compiles it all.")
    return [name for name in (CACHE_GROUP, keys) if name in held]


def copy_name(part: str) -> str:
    """What the copy of a build is kept under. Each suite's is its own, since two writing one entry at
    once would spoil it."""
    attempt = os.environ.get("GITHUB_RUN_ATTEMPT", "1")
    return f"mac-build-{os.environ['GITHUB_RUN_ID']}-{attempt}-{part}"


def build_env(part: str) -> dict[str, str]:
    """What names the commit to run, and the copy of the build a suite tests."""
    named = {"CI_SHA": os.environ["SHA"]}
    if not tested_builds(part):
        return named
    return {**named, "CI_BUILD_SHA": os.environ["BUILD_SHA"], "CI_BUILD_COPY": copy_name(part)}


def put(key: str, file: Path) -> int:
    """Writes the file to the Nx remote cache. The status it answers with, 0 when it does not."""
    url, token = os.environ.get("NX_CACHE_URL"), os.environ.get("NX_CACHE_TOKEN")
    if not url or not token:
        return 0
    headers = {"Authorization": f"Bearer {token}", "Content-Length": str(file.stat().st_size)}
    with file.open("rb") as data:
        request = urllib.request.Request(
            f"{url}/v1/cache/{key}", method="PUT", data=data, headers=headers
        )
        try:
            with urllib.request.urlopen(request, timeout=UPLOAD_LIMIT) as answer:
                return answer.status
        except urllib.error.HTTPError as error:
            return error.code
        except OSError:
            return 0


def lend(part: str, artifact: str, folder: Path) -> bool:
    """Leaves the artifact's files in the cache as a tar, and says whether they are there."""
    with TemporaryDirectory() as scratch:
        packed = Path(scratch) / "build.tar"
        with tarfile.open(packed, "w") as tar:
            tar.add(folder, arcname=".")
        status = put(f"{copy_name(part)}-{artifact}", packed)
    return 200 <= status < 300


class CodemagicMac:
    name = "Codemagic"

    def __init__(self, build: str) -> None:
        self.id = build
        self.url = f"https://codemagic.io/app/{APP}/build/{build}"
        self.found: dict[str, Any] = {}

    @classmethod
    def start(cls, part: str) -> "CodemagicMac":
        if not os.environ.get("CODEMAGIC_API_TOKEN"):
            raise PartFailed("this run has no CODEMAGIC_API_TOKEN secret")
        groups = groups_for(part)
        if tested_builds(part) and CACHE_GROUP not in groups:
            raise PartFailed(
                f"without its {CACHE_GROUP} group, Codemagic cannot read the build to test"
            )
        tag = os.environ.get("TAG")
        body = {
            "workflow_id": workflow_id(part),
            **({"tag": tag} if tag else {"branch": os.environ["BRANCH"]}),
            "environment": {"variables": build_env(part), "groups": groups},
        }
        return cls(call("POST", f"apps/{APP}/builds", body)["data"]["id"])

    def look(self) -> Look:
        self.found = call("GET", f"builds/{self.id}")["data"]
        status = self.found["status"]
        if status in IN_LINE:
            return Look(Phase.IN_LINE, status)
        return Look(Phase.OVER if status in ENDED else Phase.RUNNING, status)

    def cancel(self) -> None:
        call("POST", f"builds/{self.id}/cancel")

    def judge(self) -> None:
        found = self.found
        if found["status"] == "finished":
            return
        why = found.get("failure_message") or found["status"]
        if found["status"] == "failed":
            failed = call("GET", f"builds/{self.id}/actions?status=failed&page_size=100")["data"]
            why = ", ".join(action["name"] for action in failed) or why
        raise PartFailed(f"{why} ({self.url})")

    def fetch(self, artifacts: list[str]) -> None:
        """Codemagic lists only the kinds of file it knows, apps and zips. A tar comes in the bundle,
        its zip of everything the build kept."""
        bundle = temp("codemagic-bundle.zip")
        try:
            url = next(
                file["short_lived_download_url"]
                for file in self.found["artifacts"]
                if file["type"] == "bundle"
            )
            with (
                urllib.request.urlopen(url, timeout=REQUEST_LIMIT) as answer,
                bundle.open("wb") as file,
            ):
                shutil.copyfileobj(answer, file)
            with zipfile.ZipFile(bundle) as kept:
                members = {Path(name).name: name for name in kept.namelist()}
                for artifact in artifacts:
                    with (
                        kept.open(members[f"{artifact}.tar"]) as packed,
                        tarfile.open(fileobj=packed, mode="r|") as tar,
                    ):
                        tar.extractall(handoff(artifact), filter="data")
        finally:
            bundle.unlink(missing_ok=True)
