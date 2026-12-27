"""The workflows and actions as data, for the tests that hold them to their rules."""

import json
import re
from pathlib import Path

import yaml

from ci_devices import (
    build_key,
    builds,
)

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github/workflows"
ACTIONS = ROOT / ".github/actions"
PULL_REQUEST = "pull-request-checks.yml"
# The job that builds every project of the workspace, which no native build waits for.
PROJECTS_JOB = "build-projects"
# The job that finds which native jobs already did their work, and each job's own entry in its
# answer, which the job hands its action. Raven's desktop jobs build one app in several parts, so
# each of their steps names its part's entry (`step_pass`).
KEYS_JOB = "keys"
# The action main's jobs that need no device run their suite through, and the one the Mac's
# Playwright suite shares with its pull request's player tests.
SUITE_ACTION = "e2e-suite"
# Each device that builds an app of its own, and its group.
DEVICES = {device: facts["group"] for device, facts in builds().items()}
# Raven for the Mac and for Windows, each one app in one job: its engine, the app packaged with it
# and, on the Mac, the player's tests, each part by the entry it is remembered under and the action
# that holds its steps, in order.
MAC_JOB = "build-mac"
WINDOWS_JOB = "build-windows"
JOB_PARTS = {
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
# Each pull request native job and the actions that hold its steps, in order: a job for each device
# an app is built for, for each computer, and for Raven on Fire TV, which no flow on main runs, so
# the device table leaves it out.
JOB_ACTIONS = {
    **{build_key(device): ["raven-app-build"] for device in DEVICES},
    "build-vega": ["raven-vega-app"],
    "build-wren-mac": ["wren-mac-app"],
    **{job: list(parts.values()) for job, parts in JOB_PARTS.items()},
}
# The native jobs a pull request lists. It selects nothing; main lists the selection alone.
NATIVE_JOBS = sorted(JOB_ACTIONS)


def load_workflow(name: str) -> dict:
    return yaml.load((WORKFLOWS / name).read_text(), Loader=yaml.BaseLoader)


def load_action(name: str) -> dict:
    return yaml.load((ACTIONS / name / "action.yml").read_text(), Loader=yaml.BaseLoader)


def standard_checks() -> list[dict]:
    """The rows of the pull request's `standard-checks` matrix."""
    return load_workflow(PULL_REQUEST)["jobs"]["standard-checks"]["strategy"]["matrix"]["check"]


def needs_of(job: dict) -> list[str]:
    needs = job.get("needs", [])
    return needs if isinstance(needs, list) else [needs]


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
