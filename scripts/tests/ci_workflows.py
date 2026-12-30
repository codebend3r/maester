"""The workflows and actions as data, for the tests that hold them to their rules."""

import json
import re
from pathlib import Path

import yaml

from ci_devices import (
    MAIN,
    build_key,
    builds,
    devices,
    is_apple,
)
from mac_parts import parts

ROOT = Path(__file__).resolve().parents[2]
JOB_SUITES = ROOT / "tooling/ci/jobSuites.json"
WORKFLOWS = ROOT / ".github/workflows"
ACTIONS = ROOT / ".github/actions"
PULL_REQUEST = "pull-request-checks.yml"
# The job that builds every project of the workspace, which no native build waits for.
PROJECTS_JOB = "build-projects"
# The job that finds which native jobs already did their work, and each job's own entry in its
# answer, which the job hands its action. A job that does its work in several parts has an entry for
# each, which that part's step names (`step_pass`).
KEYS_JOB = "keys"
# The action main's jobs that need no device run their suite through.
SUITE_ACTION = "e2e-suite"
# The one workflow with a job on a GitHub Mac, which scripts/macs.py starts.
MAC_WORKFLOW = "mac-part.yml"
# Each workflow's jobs that run a part of the Macs' work, by the part. Each is named for the key its
# part is remembered under. Raven for the Mac has three keys, so its build has a name of its own.
MAC_JOBS = {
    name: {
        next(iter(keys)) if len(keys) == 1 else "build-mac": part
        for part, keys in parts(name).items()
    }
    for name in (PULL_REQUEST, MAIN)
}
# The devices whose builds and suites run on a Mac.
APPLE_DEVICES = [device for device, facts in devices().items() if is_apple(facts)]
# Each Android device that builds an app of its own, and its group.
DEVICES = {
    device: facts["group"] for device, facts in builds().items() if device not in APPLE_DEVICES
}
# The job that does its work in several parts: Raven for Windows makes its engine and the app
# packaged with it. Each part is named by the entry it is remembered under and the action that holds
# its steps.
WINDOWS_JOB = "build-windows"
JOB_PARTS = {
    WINDOWS_JOB: {
        "windows-native": "raven-windows-native",
        "windows-app": "raven-windows-app",
    },
}
# Each native job of a pull request and the actions that hold its steps, in order: one for each Android
# device an app is built for, for Windows, and for Raven on Fire TV, which no flow on main runs, so
# the device table leaves it out.
JOB_ACTIONS = {
    **{build_key(device): ["raven-app-build"] for device in DEVICES},
    "build-vega": ["raven-vega-app"],
    **{job: list(parts.values()) for job, parts in JOB_PARTS.items()},
}
# The native jobs a pull request lists. It selects nothing; main lists the selection alone.
NATIVE_JOBS = sorted(JOB_ACTIONS)


def load_workflow(name: str) -> dict:
    return yaml.load((WORKFLOWS / name).read_text(), Loader=yaml.BaseLoader)


def job_suites(workflow: str) -> dict[str, dict]:
    """Each job id the keys script names for a workflow, and what the script hashes for it."""
    return json.loads(JOB_SUITES.read_text())[workflow]


def load_codemagic() -> dict:
    return yaml.load((ROOT / "codemagic.yaml").read_text(), Loader=yaml.SafeLoader)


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
