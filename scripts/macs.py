"""Runs the Macs' work, every Mac build, end to end suite and release, on whichever Mac is free first.

    python3 scripts/macs.py run <part>   one part, start to end
    python3 scripts/macs.py stop         cancels what the job was waiting for, if anything

A Linux job runs each part (the mac-part action), so parts run side by side. A part is a workflow of
codemagic.yaml. Codemagic is asked first. When it has no Mac free within GRACE, or takes no build at
all (out of minutes, it answers 402), GitHub is asked for one of its Macs too, and the part stands in
both lines: whichever hands out a Mac first runs it, and the other is canceled before it starts. A
release waits for Codemagic alone, which holds its keys.

A suite never builds an app. It is given the pull request's build, or fails when there is none.
"""

import http.client
import json
import os
import shutil
import sys
import tarfile
import time
import zipfile
from typing import Any

import codemagic_macs
import github_macs
from codemagic_macs import CodemagicMac
from github_macs import GithubMac
from mac_parts import STAGES, TAKEN, Mac, PartFailed, Phase, parts, temp, tested_builds

MACS: dict[str, type[Mac]] = {mac.name: mac for mac in (CodemagicMac, GithubMac)}

MINUTE = 60
POLL = 20
# How long Codemagic has to hand out a Mac before GitHub is asked for one too.
GRACE = 40
# GitHub now and then drops a job no Mac came for, which is asked for again.
DISPATCHES = 5
# GitHub gives a job 360 minutes, which has to hold the part's wait and its uploads.
JOB_LIMIT = 350 * MINUTE

OUT_OF_TIME = (
    "this job ran out of time before a Mac was done. Run it again: what passed is not done again"
)


def output(**values: str) -> None:
    with open(os.environ["GITHUB_OUTPUT"], "a") as file:
        file.writelines(f"{name}={value}\n" for name, value in values.items())


def time_left() -> float:
    """What is left of the job, counted from the first look at it."""
    started = temp("mac-started")
    if not started.exists():
        started.write_text(str(time.time()))
    return float(started.read_text()) + JOB_LIMIT - time.time()


def say(text: str) -> None:
    print(f"{time.strftime('%H:%M:%S')} {text}", flush=True)


def reuse(key: str, artifacts: list[str], found: dict[str, Any]) -> bool:
    """Whether an earlier run did this key's work, with every artifact it made downloaded again."""
    if not found.get("passed"):
        return False
    # A run started again has lost the artifacts its attempt before uploaded.
    if artifacts and found["run"] == os.environ["GITHUB_RUN_ID"]:
        return False
    for artifact in artifacts:
        name = f"{artifact}-{found['sha']}"
        try:
            github_macs.download(found["run"], name, temp("handoff") / artifact)
        except PartFailed as why:
            print(f"Run {found['run']} no longer holds {artifact}: {why}")
            return False
    print(f"{key}: run {found['run']} already did this on the same inputs.")
    return True


def lend_builds(part: str) -> bool:
    """Checks the build a suite tests is there, and leaves Codemagic a copy. Says whether Codemagic can
    read it."""
    run_id, sha = os.environ.get("BUILD_RUN_ID"), os.environ.get("BUILD_SHA")
    is_lent = True
    for artifact in tested_builds(part):
        folder = temp("build") / artifact
        shutil.rmtree(folder, ignore_errors=True)
        try:
            if not run_id or not sha:
                raise PartFailed("the selection names none")
            github_macs.download(run_id, f"{artifact}-{sha}", folder)
        except PartFailed as why:
            raise PartFailed(
                f"the merged pull request left no {artifact} to test, and a suite never builds one:"
                f" {why}"
            ) from why
        is_lent = codemagic_macs.lend(part, artifact, folder) and is_lent
        shutil.rmtree(folder)
    if not is_lent:
        print(
            f"::warning title={part}::The cache did not take the build, so only GitHub can run it"
        )
    return is_lent


def remember(macs: list[Mac]) -> None:
    """Names what is running or in line, for `stop`."""
    temp("macs").write_text(json.dumps([[mac.name, mac.id] for mac in macs]))


def cancel(mac: Mac) -> None:
    try:
        mac.cancel()
    except PartFailed as why:
        print(f"Not canceled on {mac.name}: {why}")


def stop() -> None:
    """Cancels what the job waits for, so a run nobody reads holds no Mac."""
    waited = temp("macs")
    if not waited.exists():
        return
    for name, run_id in json.loads(waited.read_text()):
        cancel(MACS[name](run_id))
    waited.unlink()


def ask(kind: type[Mac], part: str, refusals: list[str]) -> list[Mac]:
    """The part's place in one line, or none when it was refused, which `refusals` then says."""
    try:
        mac = kind.start(part)
    except PartFailed as why:
        refusals.append(str(why))
        print(f"::warning title={part}::{kind.name} did not take it: {why}")
        return []
    say(f"in {kind.name}'s line: {mac.url}")
    return [mac]


def claim(part: str, *, can_use_codemagic: bool) -> Mac:
    """The first Mac either line hands out, Codemagic's when both do at once."""
    if time_left() <= 0:
        raise PartFailed(OUT_OF_TIME)
    refusals: list[str] = []
    macs = ask(CodemagicMac, part, refusals) if can_use_codemagic else []
    remember(macs)
    asked_at = time.time()
    # A release has no stage, and GitHub's Macs have none of its keys.
    dispatches_left = DISPATCHES if os.environ["WORKFLOW"] in STAGES else 0
    while time_left() > 0:
        looks = [(mac, mac.look()) for mac in macs]
        winner = next((mac for mac, look in looks if look.phase in TAKEN), None)
        if winner:
            for loser in (mac for mac in macs if mac is not winner):
                cancel(loser)
            remember([winner])
            return winner
        macs = [mac for mac, look in looks if look.phase is not Phase.LOST]
        is_late = not macs or time.time() - asked_at >= GRACE
        has_github = any(mac.name == GithubMac.name for mac in macs)
        if is_late and not has_github and dispatches_left:
            dispatches_left -= 1
            macs += ask(GithubMac, part, refusals)
        remember(macs)
        if not macs and not dispatches_left:
            raise PartFailed("; ".join(dict.fromkeys(refusals)) or "GitHub kept dropping the job")
        time.sleep(POLL)
    raise PartFailed(OUT_OF_TIME)


def wait(mac: Mac) -> None:
    """Until the run ended, while the job has time."""
    status = ""
    while time_left() > 0:
        look = mac.look()
        if look.status != status:
            status = look.status
            say(f"{mac.name}: {status}")
        if look.phase is Phase.OVER:
            return
        time.sleep(POLL)
    raise PartFailed(OUT_OF_TIME)


def download(mac: Mac, artifacts: list[str]) -> None:
    """Unpacks each artifact, a tar mac_pack.sh made, into a folder of its own."""
    if not artifacts:
        return
    try:
        mac.fetch(artifacts)
    except (
        StopIteration,
        KeyError,
        OSError,
        http.client.HTTPException,
        tarfile.TarError,
        zipfile.BadZipFile,
        PartFailed,
    ) as error:
        raise PartFailed(f"the artifacts did not come back from {mac.name}: {error!r}") from error


def run(part: str) -> None:
    keys = parts(os.environ["WORKFLOW"])[part]
    passes = json.loads(os.environ.get("PASSES") or "{}")
    shutil.rmtree(temp("handoff"), ignore_errors=True)
    todo = [key for key, made in keys.items() if not reuse(key, made, passes.get(key) or {})]
    try:
        if todo:
            mac = claim(part, can_use_codemagic=lend_builds(part))
            print(f"::notice title={part} runs on {mac.name}::{mac.url}")
            wait(mac)
            temp("macs").unlink()
            mac.judge()
            download(mac, [artifact for key in todo for artifact in keys[key]])
    except PartFailed as why:
        stop()
        sys.exit(f"::error title={part} did not pass::{why}")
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
