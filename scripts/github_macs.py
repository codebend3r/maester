"""GitHub's side of scripts/macs.py: a part on one of its Macs, which is a run of mac-part.yml, and the
artifacts of any run.

A run of its own can be canceled by itself while it stands in GitHub's line. A job of the pull
request's run could not, and would hold the run open until a Mac came for it.
"""

import json
import os
import shutil
import subprocess
import tarfile
import time
from pathlib import Path
from typing import Any

from mac_parts import (
    TAKEN,
    Look,
    PartFailed,
    Phase,
    handoff,
    temp,
    tested_builds,
    workflow_id,
)

MAC_WORKFLOW = "mac-part.yml"
# The one artifact a run uploads, which holds a tar for each the part makes.
HANDOFF = "handoff"
# How often a run is looked at in line and once it has a Mac, in seconds.
LINE_POLL = 60
RUNNING_POLL = 120


def gh(*arguments: str, body: dict[str, Any] | None = None) -> str:
    done = subprocess.run(
        ["gh", *arguments],
        input=None if body is None else json.dumps(body),
        capture_output=True,
        text=True,
        check=False,
    )
    if done.returncode != 0:
        raise PartFailed(done.stderr.strip() or f"gh {arguments[0]} exited {done.returncode}")
    return done.stdout


def api(path: str) -> str:
    return f"repos/{os.environ['GITHUB_REPOSITORY']}/{path}"


def state(run_id: str) -> tuple[str, str] | None:
    """The run's status and its conclusion, or nothing when GitHub gave no answer."""
    try:
        found = json.loads(gh("api", api(f"actions/runs/{run_id}")))
    except (PartFailed, json.JSONDecodeError) as why:
        print(f"GitHub gave no answer for run {run_id}: {why}")
        return None
    return found["status"], found["conclusion"] or ""


def had_mac(run_id: str) -> bool:
    """Whether a Mac ever took the run's job. Unknown counts as yes, so nothing runs twice."""
    try:
        jobs = json.loads(gh("api", api(f"actions/runs/{run_id}/jobs")))["jobs"]
    except (PartFailed, json.JSONDecodeError):
        return True
    return any(job["runner_name"] for job in jobs)


def download(run_id: str, name: str, folder: Path) -> None:
    repository = os.environ["GITHUB_REPOSITORY"]
    gh("run", "download", run_id, "--repo", repository, "--name", name, "--dir", str(folder))


class GithubMac:
    name = "GitHub"

    def __init__(self, run: str) -> None:
        self.id = run
        self.url = f"https://github.com/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{run}"
        self.last = Look(Phase.IN_LINE, "queued")
        self.looked_at = 0.0

    @classmethod
    def start(cls, part: str) -> "GithubMac":
        inputs = {"workflow": workflow_id(part), "sha": os.environ["SHA"]}
        if tested_builds(part):
            inputs |= {
                "build_run": os.environ["BUILD_RUN_ID"],
                "build_sha": os.environ["BUILD_SHA"],
            }
        path = api(f"actions/workflows/{MAC_WORKFLOW}/dispatches")
        body = {"ref": os.environ["BRANCH"], "inputs": inputs, "return_run_details": True}
        answer = gh("api", "--method", "POST", path, "--input", "-", body=body)
        try:
            return cls(str(json.loads(answer)["workflow_run_id"]))
        except (json.JSONDecodeError, KeyError) as error:
            raise PartFailed(f"GitHub named no run for {inputs['workflow']}") from error

    def look(self) -> Look:
        """GitHub gives a repository's jobs 1,000 calls an hour between them, so most looks answer
        what the last one saw, and one that got no answer does too."""
        wait = RUNNING_POLL if self.last.phase in TAKEN else LINE_POLL
        if time.time() - self.looked_at < wait:
            return self.last
        self.looked_at = time.time()
        found = state(self.id)
        if found:
            status, conclusion = found
            self.last = Look(self.phase_of(status, conclusion), conclusion or status)
        return self.last

    def phase_of(self, status: str, conclusion: str) -> Phase:
        if status != "completed":
            return Phase.RUNNING if status == "in_progress" else Phase.IN_LINE
        # A run ends canceled with no Mac when GitHub dropped it out of its line.
        was_taken = conclusion == "success" or self.last.phase in TAKEN or had_mac(self.id)
        return Phase.OVER if was_taken else Phase.LOST

    def cancel(self) -> None:
        gh("api", "--method", "POST", api(f"actions/runs/{self.id}/cancel"))

    def judge(self) -> None:
        if self.last.status != "success":
            raise PartFailed(f"{self.last.status} ({self.url})")

    def fetch(self, artifacts: list[str]) -> None:
        packed = temp("github-handoff")
        shutil.rmtree(packed, ignore_errors=True)
        download(self.id, HANDOFF, packed)
        for artifact in artifacts:
            with tarfile.open(packed / f"{artifact}.tar") as tar:
                tar.extractall(handoff(artifact), filter="data")
