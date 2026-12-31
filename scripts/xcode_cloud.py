"""Runs one end to end suite on Xcode Cloud, and ends as it ended.

    python3 scripts/xcode_cloud.py xcode-cloud/e2e-ipad-player/123-1 <commit> <folder for the logs>

Names the branch to build, which says which suite the Mac runs
(tooling/ci/xcode-cloud/ci_scripts/ci_pre_xcodebuild.sh), and the commit it holds. The branch is
already on GitHub: Apple's API starts a build of a branch and takes neither a commit nor a parameter.
Waits for the build and saves its logs, which Apple's API hands out as zips.

It reads the App Store Connect API key `app_store_connect.py` names.
"""

import json
import shutil
import sys
import urllib.parse
import urllib.request
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from app_store_connect import AppleError, Call, connect_from_environment, get, poll

PROJECT = Path(__file__).resolve().parents[1] / "tooling/ci/xcode-cloud/MaesterCloud.xcodeproj"
# Xcode writes the ids Apple gave the project here. Apple's list of products leaves out one of the
# kind a framework alone makes, so its id is read rather than looked up.
MANIFEST = PROJECT / "xcshareddata/xcodecloud/manifest.json"
WORKFLOW = "Default"

# Apple hears of a new branch from GitHub, a moment after it is pushed.
BRANCH_LIMIT = 10 * 60
# Inside the 120 minutes e2e-tests.yml gives the job, so a build that hangs is reported by name.
BUILD_LIMIT = 100 * 60
DOWNLOAD_LIMIT = 5 * 60

COMPLETE = "COMPLETE"
SUCCEEDED = "SUCCEEDED"
LOGS = "LOG_BUNDLE"


def every(call: Call, path: str) -> Iterator[dict[str, Any]]:
    """Every entry of a list Apple answers a page at a time."""
    params = {"limit": "200"}
    while params:
        answer = get(call, path, params)
        yield from answer["data"]
        following = answer.get("links", {}).get("next", "")
        params = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(following).query))


def workflow_id(call: Call) -> str:
    product = json.loads(MANIFEST.read_text())["targets"][0]["id"]
    for workflow in every(call, f"ciProducts/{product}/workflows"):
        if workflow["attributes"]["name"] == WORKFLOW:
            return workflow["id"]
    raise AppleError(f"Xcode Cloud has no workflow named {WORKFLOW}")


def branch_id(call: Call, *, repository: str, branch: str) -> str | None:
    canonical = f"refs/heads/{branch}"
    for reference in every(call, f"scmRepositories/{repository}/gitReferences"):
        if reference["attributes"]["canonicalName"] == canonical:
            return reference["id"]
    return None


def start(call: Call, *, workflow: str, reference: str) -> str:
    build = {
        "type": "ciBuildRuns",
        "relationships": {
            "workflow": {"data": {"type": "ciWorkflows", "id": workflow}},
            "sourceBranchOrTag": {"data": {"type": "scmGitReferences", "id": reference}},
        },
    }
    return call("POST", "ciBuildRuns", {"data": build})["data"]["id"]


def completed(call: Call, build: str) -> dict[str, Any] | None:
    """The build once it has ended, or None while it waits for a Mac or runs."""
    found = get(call, f"ciBuildRuns/{build}", {})["data"]["attributes"]
    print(f"Build {found['number']}: {found['executionProgress']}", flush=True)
    return found if found["executionProgress"] == COMPLETE else None


def save_logs(call: Call, *, build: str, folder: Path) -> None:
    """Prints what Xcode Cloud found wrong and saves the logs of each of the build's actions."""
    folder.mkdir(parents=True, exist_ok=True)
    for action in every(call, f"ciBuildRuns/{build}/actions"):
        for issue in every(call, f"ciBuildActions/{action['id']}/issues"):
            print(f"{issue['attributes']['issueType']}: {issue['attributes']['message']}")
        for artifact in every(call, f"ciBuildActions/{action['id']}/artifacts"):
            facts = artifact["attributes"]
            if facts["fileType"] != LOGS:
                continue
            saved = folder / Path(facts["fileName"]).name
            with (
                urllib.request.urlopen(facts["downloadUrl"], timeout=DOWNLOAD_LIMIT) as answer,
                saved.open("wb") as file,
            ):
                shutil.copyfileobj(answer, file)
            print(f"Saved {saved.name}")


def run(call: Call, *, branch: str, commit: str, logs: Path) -> None:
    workflow = workflow_id(call)
    repository = get(call, f"ciWorkflows/{workflow}/repository", {})["data"]["id"]
    reference = poll(
        lambda: branch_id(call, repository=repository, branch=branch),
        limit=BRANCH_LIMIT,
        failure="Xcode Cloud had not seen it",
    )
    build = start(call, workflow=workflow, reference=reference)
    ended = poll(
        lambda: completed(call, build), limit=BUILD_LIMIT, failure="the build had not ended"
    )
    try:
        save_logs(call, build=build, folder=logs)
    # The suite's own result stands whether or not its logs could be had.
    except (AppleError, OSError) as error:
        print(f"The logs could not be saved: {error}")
    if ended["completionStatus"] != SUCCEEDED:
        raise AppleError(f"build {ended['number']} ended as {ended['completionStatus']}")
    built = ended["sourceCommit"]["commitSha"]
    if built != commit:
        raise AppleError(f"build {ended['number']} tested {built}, not {commit}")


def main(args: list[str]) -> None:
    if len(args) != 3:
        sys.exit("Usage: xcode_cloud.py <branch> <commit> <folder for the logs>")
    branch, commit, logs = args
    call = connect_from_environment()
    try:
        run(
            call,
            branch=branch,
            commit=commit,
            logs=Path(logs),
        )
    except AppleError as error:
        sys.exit(f"{branch} did not pass on Xcode Cloud: {error}")
    print(f"{branch} passed on Xcode Cloud")


if __name__ == "__main__":
    main(sys.argv[1:])
