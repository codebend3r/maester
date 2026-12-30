"""Runs the Mac jobs' work on Codemagic, and hands GitHub's Macs what Codemagic cannot take.

    python3 scripts/codemagic.py run <part>   one part, a workflow of codemagic.yaml, start to end
    python3 scripts/codemagic.py handed       which parts of the job GitHub's Macs have to run
    python3 scripts/codemagic.py stop         cancels the build the job was waiting for, if any

The `codemagic` job of pull-request-checks.yml and of e2e-tests.yml runs it on Linux, a part a step
(the codemagic action). A part goes to GitHub's Macs when Codemagic is out of minutes (it answers
402), refuses the build, keeps it in line too long, or fails before the part's own work: only a
check that failed there fails the job.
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

from ci_devices import MAIN, PULL_REQUEST, build_key, builds, devices, e2e_job, is_apple

API = "https://codemagic.io/api/v3"
APP = "6b33b951a7cb5497791a001e"
# The variable group that turns the Nx remote cache on in a build, once Codemagic has it.
CACHE_GROUP = "nx-cache"
# What a build does for each workflow: codemagic.yaml's steps read it as CI_STAGE.
STAGES = {PULL_REQUEST: "build", MAIN: "e2e"}
# The steps of codemagic.yaml whose failure is the commit's. Any other sets the Mac up.
CHECKS = {
    "🏗️ Build",
    "🎬 Flows",
    "🔩 Build Raven's engine",
    "🍎 Build Raven's app",
    "🧪 Test Raven's player",
    "🎬 E2E Raven Mac desktop",
    "🍎 Build Wren's app",
    "🎵 E2E Wren Mac desktop",
}
WAITING = {"initializing", "queued", "waiting"}
ENDED = {"finished", "failed", "canceled", "timeout", "skipped"}

MINUTE = 60
POLL = 20
REQUEST_LIMIT = 60
TRIES = 6
# The longest codemagic.yaml lets a build run, and room for its machine to start and stop.
BUILD_LIMIT = 130 * MINUTE
# How long a build waits behind other runs' before GitHub takes it.
QUEUE_LIMIT = 60 * MINUTE
# The job's own limit is 360 minutes, which has to hold the last build it starts.
JOB_LIMIT = 350 * MINUTE

# A workflow's parts: each one's keys, as jobSuites.json names them, with the artifacts each makes.
Part = dict[str, list[str]]


class HandOver(Exception):
    """Codemagic cannot do this part, so GitHub's Macs do."""


class CheckFailed(Exception):
    """The part ran on Codemagic, and the commit failed it."""


def parts(workflow: str) -> dict[str, Part]:
    def name(key: str) -> str:
        device = devices()[key]
        return f"{device['product']}-{device['label']}".lower().replace(" ", "-")

    if workflow == MAIN:
        suites = {name(key): {e2e_job(key): []} for key, d in devices().items() if is_apple(d)}
        return {**suites, "raven-mac": {"desktop-e2e": []}, "wren-mac": {"wren-desktop-e2e": []}}
    made = {
        name(key): {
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
    """One call to Codemagic's API. A read that gets no answer is tried again, a write never: the
    first may have started a build."""
    request = urllib.request.Request(
        f"{API}/{path}",
        method=method,
        data=None if body is None else json.dumps(body).encode(),
        headers={
            "x-auth-token": os.environ["CODEMAGIC_API_TOKEN"],
            "content-type": "application/json",
        },
    )
    tries = TRIES if method == "GET" else 1
    for left in reversed(range(tries)):
        try:
            with urllib.request.urlopen(request, timeout=REQUEST_LIMIT) as answer:
                return json.loads(answer.read() or b"{}")
        except urllib.error.HTTPError as error:
            if error.code == 402:
                raise HandOver("Codemagic has no build minutes left") from error
            # A build just started is not found for a moment.
            if left == 0 or (error.code < 500 and error.code not in (404, 429)):
                raise HandOver(f"Codemagic answered {error.code} to {method} {path}") from error
        except (OSError, http.client.HTTPException, json.JSONDecodeError) as error:
            if left == 0:
                raise HandOver(f"Codemagic did not answer {method} {path}: {error}") from error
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


def start(part: str) -> str:
    if time_left() < BUILD_LIMIT:
        raise HandOver("the job has no time left to wait for another build")
    groups = call("GET", f"apps/{APP}/variable-groups?page_size=100")["data"]
    has_cache = any(group["name"] == CACHE_GROUP for group in groups)
    if not has_cache:
        print(f"::warning::Codemagic has no {CACHE_GROUP} variable group: {part} compiles it all.")
    environment = {
        "variables": {
            "CI_STAGE": STAGES[os.environ["WORKFLOW"]],
            "CI_SHA": os.environ["SHA"],
        },
        "groups": [CACHE_GROUP] if has_cache else [],
    }
    branch = os.environ["BRANCH"]
    body = {"workflow_id": part, "branch": branch, "environment": environment}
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
    except HandOver as why:
        print(f"Not canceled: {why}")
    waited.unlink()


def wait(build: str) -> dict[str, Any]:
    """The build once it ended. One that waits in line, or runs, too long is handed over."""
    queued_until = time.time() + min(QUEUE_LIMIT, time_left() - BUILD_LIMIT)
    started = None
    status = ""
    while True:
        found = call("GET", f"builds/{build}")["data"]
        if found["status"] != status:
            status = found["status"]
            print(f"{time.strftime('%H:%M:%S')} {status}", flush=True)
        if status in ENDED:
            return found
        if status in WAITING and time.time() > queued_until:
            raise HandOver("Codemagic kept the build in line too long")
        if status not in WAITING:
            started = started or time.time()
            if time.time() > started + BUILD_LIMIT:
                raise HandOver("the build outlasted Codemagic's own limit")
        time.sleep(POLL)


def judge(found: dict[str, Any]) -> None:
    if found["status"] == "finished":
        return
    why = found.get("failure_message") or found["status"]
    if found["status"] == "failed":
        failed = call("GET", f"builds/{found['id']}/actions?status=failed&page_size=100")["data"]
        checks = [action["name"] for action in failed if action["name"] in CHECKS]
        if checks:
            raise CheckFailed(", ".join(checks))
    raise HandOver(f"the build did not get to its own work ({why})")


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
        raise HandOver(f"the artifacts did not come back from Codemagic: {error!r}") from error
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
                raise HandOver("this run has no CODEMAGIC_API_TOKEN")
            build = start(part)
            print(f"::notice title={part}::https://codemagic.io/app/{APP}/build/{build}")
            found = wait(build)
            temp("codemagic-build").unlink()
            judge(found)
            download(found, [artifact for key in todo for artifact in keys[key]])
    except HandOver as why:
        stop()
        print(f"::notice title={part} runs on GitHub::{why}")
        with temp("codemagic-handed").open("a") as file:
            file.write(f"{part}\n")
        output(uploads="[]", keys="")
        return
    except CheckFailed as checks:
        sys.exit(f"::error title={part} failed on Codemagic::{checks}")
    output(
        uploads=json.dumps([artifact for made in keys.values() for artifact in made]),
        # A lookup that made no keys remembers nothing.
        keys=" ".join(passes[key]["key"] for key in todo if key in passes),
    )


def handed() -> None:
    listed = temp("codemagic-handed")
    names = listed.read_text().split() if listed.exists() else []
    is_apple_handed = any(not name.endswith("-mac") for name in names)
    output(handed=json.dumps(names), apple=json.dumps(is_apple_handed))


def main() -> None:
    match sys.argv[1:]:
        case ["run", part]:
            run(part)
        case ["handed"]:
            handed()
        case ["stop"]:
            stop()
        case _:
            sys.exit(__doc__)


if __name__ == "__main__":
    main()
