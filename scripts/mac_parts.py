"""The parts of the Macs' work, and what Codemagic's Macs and GitHub's agree on.

A part is one build, one end to end suite or one release: a workflow of codemagic.yaml. This says
which parts each GitHub workflow has, what each makes and which build each suite tests, and what
scripts/macs.py asks of a part's run on either kind of Mac (codemagic_macs.py, github_macs.py).
"""

import os
import shutil
from enum import Enum, auto
from pathlib import Path
from typing import NamedTuple, Protocol

from ci_devices import MAIN, PULL_REQUEST, Device, build_key, builds, devices, e2e_job, is_apple

DESKTOP_RELEASE = "desktop-release.yml"
TESTFLIGHT = "testflight-release.yml"
# What a part does for each workflow, which its workflow of codemagic.yaml is named for. A release's
# has a name of its own.
STAGES = {PULL_REQUEST: "build", MAIN: "e2e"}
WORKFLOWS = (PULL_REQUEST, MAIN, DESKTOP_RELEASE, TESTFLIGHT)

# What a pull request built that each desktop suite runs on. Wren for the Mac has no native code, and
# its suite runs the page's own bundle.
DESKTOP_TESTS = {"raven-mac": ["raven-native-handoff"], "wren-mac": []}

# A workflow's parts: each one's keys, as jobSuites.json names them, with the artifacts each makes.
# A release is remembered under none, so its one key is its own name.
Part = dict[str, list[str]]


class PartFailed(Exception):
    """The part did not pass, or a Mac could not be asked for, and why."""


class Phase(Enum):
    """How far a part's run has come on a Mac."""

    IN_LINE = auto()
    # Dropped before any Mac took it, so it can be asked for again.
    LOST = auto()
    RUNNING = auto()
    OVER = auto()


# The phases of a run a Mac took.
TAKEN = {Phase.RUNNING, Phase.OVER}


class Look(NamedTuple):
    phase: Phase
    # What the Mac's own service calls it.
    status: str


class Mac(Protocol):
    """A part's run on one of the two kinds of Mac."""

    name: str
    id: str
    url: str

    @classmethod
    def start(cls, part: str) -> "Mac": ...
    def look(self) -> Look: ...
    def cancel(self) -> None: ...
    def judge(self) -> None: ...
    def fetch(self, artifacts: list[str]) -> None: ...


def app_artifacts(device: Device) -> list[str]:
    """What a device's build uploads: the app, and an Apple TV's test project beside it."""
    app = device["artifact"]
    return [app, f"{app}-test-project"] if device["platform"] == "tvos" else [app]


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
    apps = {
        name(device): {build_key(key): app_artifacts(device)}
        for key, device in builds().items()
        if is_apple(device)
    }
    return {
        **apps,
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


def workflow_id(part: str) -> str:
    """The part's workflow in codemagic.yaml."""
    stage = STAGES.get(os.environ["WORKFLOW"])
    return f"{stage}-{part}" if stage else part


def tested_builds(part: str) -> list[str]:
    """The artifacts of the pull request's build that a suite runs on."""
    if os.environ["WORKFLOW"] != MAIN:
        return []
    if part in DESKTOP_TESTS:
        return DESKTOP_TESTS[part]
    return app_artifacts(
        next(d for key, d in devices().items() if e2e_job(key) in parts(MAIN)[part])
    )


def temp(name: str) -> Path:
    return Path(os.environ["RUNNER_TEMP"]) / name


def handoff(artifact: str) -> Path:
    """An empty folder for an artifact, which the action uploads."""
    folder = temp("handoff") / artifact
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    return folder
