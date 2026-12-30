"""The workflows and actions as data, for the tests that hold them to their rules."""

import json
import re
from pathlib import Path

import yaml

from ci_devices import (
    build_key,
    builds,
    devices,
    is_apple,
)

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github/workflows"
ACTIONS = ROOT / ".github/actions"
PULL_REQUEST = "pull-request-checks.yml"
# The job that runs the Macs' work on Codemagic, in the pull request's workflow and in main's.
CODEMAGIC_JOB = "codemagic"
# The job that builds every project of the workspace, which no native build waits for.
PROJECTS_JOB = "build-projects"
# The job that finds which native jobs already did their work, and each job's own entry in its
# answer, which the job hands its action. A job that does its work in several parts has an entry for
# each, which that part's step names (`step_pass`).
KEYS_JOB = "keys"
# The action main's jobs that need no device run their suite through, and the one the Mac's
# Playwright suite shares with its pull request's player tests.
SUITE_ACTION = "e2e-suite"
# Each device that builds an app of its own, and its group.
DEVICES = {device: facts["group"] for device, facts in builds().items()}
# The devices whose builds share one job in the pull request and whose suites share one on main, each
# a step of its own, one after another on one Mac.
APPLE_DEVICES = [device for device, facts in devices().items() if is_apple(facts)]
APPLE_BUILD_JOB = "build-apple"
APPLE_E2E_JOB = "e2e-apple"
# Each job that does its work in several parts: every Apple device's build, and Raven for the Mac and
# for Windows, whose job makes its engine, the app packaged with it and, on the Mac, the player's
# tests. Each part is named by the entry it is remembered under and the action that holds its steps.
MAC_JOB = "build-mac"
WINDOWS_JOB = "build-windows"
JOB_PARTS = {
    APPLE_BUILD_JOB: {
        build_key(device): "raven-app-build" for device in APPLE_DEVICES if device in DEVICES
    },
    MAC_JOB: {
        "desktop-native": "raven-mac-native",
        "desktop-app": "raven-mac-app",
        "desktop-test": "raven-mac-playback",
    },
    WINDOWS_JOB: {
        "windows-native": "raven-windows-native",
        "windows-app": "raven-windows-app",
    },
}
# Each pull request native job and the actions that hold its steps, in order: the one for Apple's
# devices, a job for each other device an app is built for, for each computer, and for Raven on Fire
# TV, which no flow on main runs, so the device table leaves it out.
JOB_ACTIONS = {
    **{build_key(device): ["raven-app-build"] for device in DEVICES if device not in APPLE_DEVICES},
    "build-vega": ["raven-vega-app"],
    "build-wren-mac": ["wren-mac-app"],
    **{job: list(parts.values()) for job, parts in JOB_PARTS.items()},
}
# The native jobs a pull request lists. It selects nothing; main lists the selection alone.
NATIVE_JOBS = sorted(JOB_ACTIONS)
# GitHub's Mac jobs in the pull request, which run only what Codemagic handed over.
MAC_BUILD_JOBS = {APPLE_BUILD_JOB, MAC_JOB, "build-wren-mac"}


def load_workflow(name: str) -> dict:
    return yaml.load((WORKFLOWS / name).read_text(), Loader=yaml.BaseLoader)


def is_handed(part: str) -> str:
    """The condition a Mac job or its step runs on: Codemagic handed the part over."""
    return f"contains(fromJSON(needs.{CODEMAGIC_JOB}.outputs.handed || '[]'), '{part}')"


def load_action(name: str) -> dict:
    return yaml.load((ACTIONS / name / "action.yml").read_text(), Loader=yaml.BaseLoader)


def standard_checks() -> list[dict]:
    """The rows of the pull request's `standard-checks` matrix."""
    return load_workflow(PULL_REQUEST)["jobs"]["standard-checks"]["strategy"]["matrix"]["check"]


def needs_of(job: dict) -> list[str]:
    needs = job.get("needs", [])
    return needs if isinstance(needs, list) else [needs]


def part_job(job: dict, key: str) -> dict:
    """One part of a job that does its work in several, given as a job of that part's step alone: the
    step handed the part's own entry, and the variables the step sets."""
    step = next(
        step for step in job["steps"] if f"['{key}']" in step.get("with", {}).get("pass", "")
    )
    return {"name": step["name"], "env": step.get("env", {}), "steps": [step]}


def run_lines(steps: list[dict]) -> list[str]:
    """What a list of steps runs, the steps of the repo's own actions they use included."""
    lines = []
    for step in steps:
        lines.append(step.get("run", ""))
        uses = step.get("uses", "")
        if uses.startswith("./.github/actions/"):
            lines += run_lines(load_action(uses.rsplit("/", 1)[1])["runs"]["steps"])
        if uses.endswith("/raven-mac-playback"):
            lines.append(f"bunx nx run @raven/desktop:{step['with']['target']}")
        if uses.endswith(f"/{SUITE_ACTION}"):
            lines.append(step["with"]["command"])
    return lines


def nx_commands(job: dict) -> str:
    """Every Nx command a job runs, with each root script it calls read as its command."""
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    env = job.get("env", {})
    lines = [env.get("APP_FLOWS", ""), env.get("APP_BUILD", ""), *run_lines(job["steps"])]
    text = "\n".join(lines).replace('"$WEB_PROJECT"', env.get("WEB_PROJECT", ""))
    return re.sub(r"bun run (\S+)", lambda called: scripts.get(called[1], called[0]), text)
