"""Runs the Macs' work on Codemagic: every Mac build, end to end suite and release.

    python3 scripts/codemagic.py run <part>   one part, a workflow of codemagic.yaml, start to end
    python3 scripts/codemagic.py stop         cancels the build the job was waiting for, if any

A Linux job of each workflow in STAGES runs it, a part a step (the codemagic action). A part waits
its turn for as long as the job lasts. Nothing else runs it: a part Codemagic cannot take, out of
minutes (it answers 402) or for any other reason, fails the job and says why.
"""

import http.client
import json
import os
import shutil
import subprocess
import sys
import tarfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

from ci_devices import MAIN, PULL_REQUEST, Device, build_key, builds, devices, e2e_job, is_apple

API = "https://codemagic.io/api/v3"
APP = "6b33b951a7cb5497791a001e"
# The variable group that turns the Nx remote cache on in a build, once Codemagic has it.
CACHE_GROUP = "nx-cache"
DESKTOP_RELEASE = "desktop-release.yml"
TESTFLIGHT = "testflight-release.yml"
# What a build does for each workflow: codemagic.yaml's steps read it as CI_STAGE.
STAGES = {
    PULL_REQUEST: "build",
    MAIN: "e2e",
    DESKTOP_RELEASE: "release",
    TESTFLIGHT: "release",
}
# The variable group that holds a release's keys. Only a release asks for it, so no pull request's
# build and no suite ever sees one.
KEY_GROUPS = {DESKTOP_RELEASE: "mac-signing", TESTFLIGHT: "app-store-connect"}
ENDED = {"finished", "failed", "canceled", "timeout", "skipped"}

MINUTE = 60
POLL = 20
REQUEST_LIMIT = 60
TRIES = 6
# GitHub gives a job 360 minutes, which has to hold the last part's wait and its uploads.
JOB_LIMIT = 350 * MINUTE

OUT_OF_TIME = "this job ran out of time before Codemagic was done. Run it again: what passed is not done again"

# A workflow's parts: each one's keys, as jobSuites.json names them, with the artifacts each makes.
# A release is remembered under none, so its one key is its own name.
Part = dict[str, list[str]]


class PartFailed(Exception):
    """The part did not pass on Codemagic, and why."""


def parts(workflow: str) -> dict[str, Part]:
    def name(device: Device) -> str:
        return f"{device['product']}-{device['label']}".lower().replace(" ", "-")

    if workflow == DESKTOP_RELEASE:
        return {
            "raven-mac-release": {"raven-mac-release": ["raven-player-release-darwin-arm64"]},
            "wren-mac-release": {"wren-mac-release": ["wren-release-darwin-arm64"]},
        }
    if workflow == TESTFLIGHT:
        names = [f"{name(device)}-testflight" for device in builds().values() if is_apple(device)]
        return {part: {part: [part]} for part in names}
    if workflow == MAIN:
        suites = {name(d): {e2e_job(key): []} for key, d in devices().items() if is_apple(d)}
        return {**suites, "raven-mac": {"desktop-e2e": []}, "wren-mac": {"wren-desktop-e2e": []}}
    made = {
        name(device): {
            build_key(key): [
                device["artifact"],
                *([f"{device['artifact']}-test-project"] if device["platform"] == "tvos" else []),
            ]
        }
        for key, device in builds().items()
        if is_apple(device)
    }
    return {
        **made,
        "raven-mac": {
            "desktop-native": [
                "raven-native-handoff",
                "raven-native-darwin-arm64",
                "raven-native-sources",
            ],
            "desktop-app": ["raven-player-darwin-arm64"],
            "desktop-test": [],
        },
        "wren-mac": {"build-wren-mac": ["wren-darwin-arm64"]},
    }


def temp(name: str) -> Path:
    return Path(os.environ["RUNNER_TEMP"]) / name


def output(**values: str) -> None:
    with open(os.environ["GITHUB_OUTPUT"], "a") as file:
        file.writelines(f"{name}={value}\n" for name, value in values.items())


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
        time.sleep(POLL)
    raise AssertionError("unreachable")


def reuse(key: str, artifacts: list[str], found: dict[str, Any]) -> bool:
    """Whether an earlier run did this key's work, with every artifact it made downloaded again."""
    if not found.get("passed"):
        return False
    # A run started again has lost the artifacts its attempt before uploaded.
    if artifacts and found["run"] == os.environ["GITHUB_RUN_ID"]:
        return False
    for artifact in artifacts:
        command = ["gh", "run", "download", found["run"], "--repo", os.environ["GITHUB_REPOSITORY"]]
        named = ["--name", f"{artifact}-{found['sha']}", "--dir", str(temp("handoff") / artifact)]
        if subprocess.run([*command, *named], check=False).returncode != 0:
            print(f"Run {found['run']} no longer holds {artifact}.")
            return False
    print(f"{key}: run {found['run']} already did this on the same inputs.")
    return True


def time_left() -> float:
    """What is left of the job, counted from its first part."""
    started = temp("codemagic-started")
    if not started.exists():
        started.write_text(str(time.time()))
    return float(started.read_text()) + JOB_LIMIT - time.time()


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


def start(part: str) -> str:
    if time_left() <= 0:
        raise PartFailed(OUT_OF_TIME)
    tag = os.environ.get("TAG")
    body = {
        "workflow_id": part,
        **({"tag": tag} if tag else {"branch": os.environ["BRANCH"]}),
        "environment": {
            "variables": {
                "CI_STAGE": STAGES[os.environ["WORKFLOW"]],
                "CI_SHA": os.environ["SHA"],
            },
            "groups": groups_for(part),
        },
    }
    build = call("POST", f"apps/{APP}/builds", body)["data"]["id"]
    temp("codemagic-build").write_text(build)
    return build


def stop() -> None:
    """Cancels the build the job waits for, so one nobody reads spends no minutes."""
    waited = temp("codemagic-build")
    if not waited.exists():
        return
    try:
        call("POST", f"builds/{waited.read_text()}/cancel")
    except PartFailed as why:
        print(f"Not canceled: {why}")
    waited.unlink()


def wait(build: str) -> dict[str, Any]:
    """The build once it ended, however long it stood in line, while the job has time."""
    status = ""
    while time_left() > 0:
        found = call("GET", f"builds/{build}")["data"]
        if found["status"] != status:
            status = found["status"]
            print(f"{time.strftime('%H:%M:%S')} {status}", flush=True)
        if status in ENDED:
            return found
        time.sleep(POLL)
    raise PartFailed(OUT_OF_TIME)


def judge(found: dict[str, Any]) -> None:
    if found["status"] == "finished":
        return
    why = found.get("failure_message") or found["status"]
    if found["status"] == "failed":
        failed = call("GET", f"builds/{found['id']}/actions?status=failed&page_size=100")["data"]
        why = ", ".join(action["name"] for action in failed) or why
    raise PartFailed(why)


def download(found: dict[str, Any], artifacts: list[str]) -> None:
    """Unpacks each artifact, a tar codemagic_pack.sh made, into a folder of its own.

    Codemagic lists only the kinds of file it knows, apps and zips. A tar comes in the bundle, its
    zip of everything the build kept."""
    if not artifacts:
        return
    bundle = temp("codemagic-bundle.zip")
    try:
        url = next(
            file["short_lived_download_url"]
            for file in found["artifacts"]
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
                folder = temp("handoff") / artifact
                shutil.rmtree(folder, ignore_errors=True)
                folder.mkdir(parents=True)
                with (
                    kept.open(members[f"{artifact}.tar"]) as packed,
                    tarfile.open(fileobj=packed, mode="r|") as tar,
                ):
                    tar.extractall(folder, filter="data")
    except (
        StopIteration,
        KeyError,
        OSError,
        http.client.HTTPException,
        tarfile.TarError,
        zipfile.BadZipFile,
    ) as error:
        raise PartFailed(f"the artifacts did not come back from Codemagic: {error!r}") from error
    finally:
        bundle.unlink(missing_ok=True)


def run(part: str) -> None:
    keys = parts(os.environ["WORKFLOW"])[part]
    passes = json.loads(os.environ.get("PASSES") or "{}")
    shutil.rmtree(temp("handoff"), ignore_errors=True)
    todo = [key for key, made in keys.items() if not reuse(key, made, passes.get(key) or {})]
    try:
        if todo:
            if not os.environ.get("CODEMAGIC_API_TOKEN"):
                raise PartFailed("this run has no CODEMAGIC_API_TOKEN secret")
            build = start(part)
            print(f"::notice title={part}::https://codemagic.io/app/{APP}/build/{build}")
            found = wait(build)
            temp("codemagic-build").unlink()
            judge(found)
            download(found, [artifact for key in todo for artifact in keys[key]])
    except PartFailed as why:
        stop()
        sys.exit(f"::error title={part} did not pass on Codemagic::{why}")
    output(
        uploads=json.dumps([artifact for made in keys.values() for artifact in made]),
        # A lookup that made no keys remembers nothing.
        keys=" ".join(passes[key]["key"] for key in todo if key in passes),
    )


def main() -> None:
    match sys.argv[1:]:
        case ["run", part]:
            run(part)
        case ["stop"]:
            stop()
        case _:
            sys.exit(__doc__)


if __name__ == "__main__":
    main()
