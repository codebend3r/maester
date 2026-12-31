"""The workflows and actions as data, for the tests that hold them to their rules."""

import json
import re
from pathlib import Path

import yaml

from ci_devices import (
    build_command,
    build_key,
    builds,
    devices,
    flows_command,
    is_apple,
)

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
# GitHub's runner whose Xcode every Mac job uses.
MAC_RUNNER = "xcode-27"
# The devices whose builds and suites run on a Mac.
APPLE_DEVICES = [device for device, facts in devices().items() if is_apple(facts)]
# The jobs that do their work in several parts: Raven for the Mac and for Windows each make its engine
# and the app packaged with it. Each part is named by the entry it is remembered under and the action
# that holds its steps.
WINDOWS_JOB = "build-windows"
MAC_JOB = "build-mac"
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
# Each native job of a pull request and the actions that hold its steps, in order: one for each device
# an app is built for, for each desktop app, and for Raven on Fire TV, which no flow on main runs, so
# the device table leaves it out.
JOB_ACTIONS = {
    **{
        build_key(device): ["raven-apple-build" if is_apple(facts) else "raven-app-build"]
        for device, facts in builds().items()
    },
    "build-vega": ["raven-vega-app"],
    "build-wren-mac": ["wren-mac-app"],
    **{job: list(parts.values()) for job, parts in JOB_PARTS.items()},
}
# The native jobs a pull request lists. It selects nothing; main lists the selection alone.
NATIVE_JOBS = sorted(JOB_ACTIONS)


def load_workflow(name: str) -> dict:
    return yaml.load((WORKFLOWS / name).read_text(), Loader=yaml.BaseLoader)


def job_suites(workflow: str) -> dict[str, dict]:
    """Each job id the keys script names for a workflow, and what the script hashes for it."""
    return json.loads(JOB_SUITES.read_text())[workflow]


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
        lines.append(step.get("with", {}).get("command", ""))
    return lines


def nx_commands(job: dict) -> str:
    """Every Nx command a job runs, with each root script it calls read as its command."""
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    env = job.get("env", {})
    lines = [env.get("APP_FLOWS", ""), env.get("APP_BUILD", ""), *run_lines(job["steps"])]
    text = "\n".join(lines).replace('"$WEB_PROJECT"', env.get("WEB_PROJECT", ""))
    # An Apple device's steps name its root script alone, whose driver runs its targets.
    for facts in devices().values():
        if facts["script"] == env.get("CI_SCRIPT"):
            text = text.replace('bun "$CI_SCRIPT" build', build_command(facts))
            text = text.replace("bash scripts/mac_flows.sh", flows_command(facts))
    return re.sub(r"bun run (\S+)", lambda called: scripts.get(called[1], called[0]), text)


MAIN = "e2e-tests.yml"
JOB_PASS = "${{ toJSON(fromJSON(needs.keys.outputs.passes || '{}')[github.job]) }}"
NX_CACHE_ACTION = "./.github/actions/nx-remote-cache"
NO_PASS_GIVEN = "fromJSON(inputs.pass).passed != true"
REMEMBER_ACTION = "./.github/actions/remember-pass"
# The device jobs' one table (tooling/ci/devices.json): each device by its job id suffix.
DEVICE_TABLE = devices()
# The Android devices, whose suites need an emulator on a Linux runner.
ANDROID_DEVICES = [device for device in DEVICE_TABLE if device not in APPLE_DEVICES]
NATIVE_SHA = "${{ env.NATIVE_BUILD_SHA }}"
# Each app's folder and its Nx project.
PROJECTS = {facts["dir"]: facts["project"] for facts in DEVICE_TABLE.values()}
CANCEL_STEP = {
    "name": "🛑 Cancel the run",
    "if": "failure() && github.event_name == 'pull_request'",
    "continue-on-error": "true",
    "shell": "bash",
    "env": {"GH_TOKEN": "${{ github.token }}"},
    "run": "gh run cancel ${{ github.run_id }} --repo ${{ github.repository }}",
}


def action_step(job: dict, action: str) -> dict:
    return next(step for step in job["steps"] if step.get("uses") == f"./.github/actions/{action}")


def step_pass(key: str) -> str:
    """The keys job's answer for one part of a job that builds its app in several."""
    return f"${{{{ toJSON(fromJSON(needs.keys.outputs.passes || '{{}}')['{key}']) }}}}"


def device_build(device: str) -> dict:
    """The job that builds a device's app."""
    return load_workflow(PULL_REQUEST)["jobs"][build_key(device)]


def device_flows(device: str) -> dict:
    """The job that runs a device's flows."""
    return load_workflow(MAIN)["jobs"][f"e2e-{device}"]


def runs_of(steps: list[dict]) -> str:
    return "\n".join(step.get("run", "") + step.get("with", {}).get("script", "") for step in steps)


def remembered(jobs: dict[str, dict]) -> dict[str, dict]:
    """What each entry of the keys' script stands for: a job, or one part of a job that does its work
    in several, given as a job of that part's step alone."""
    held = {}
    for name, job in jobs.items():
        if name not in JOB_PARTS:
            held[name] = job
            continue
        held |= {key: part_job(job, key) for key in JOB_PARTS[name]}
    return held


def runs_target(commands: str, projects: list[str], target: str) -> bool:
    """Whether a job's commands run the target: on each project named, or on every project."""
    many = [line for line in commands.splitlines() if "nx run-many" in line]
    listed = [line for line in many if target in line.split("-t ", 1)[-1].split(" -")[0].split()]
    if not projects:
        return any("-p " not in line for line in listed)
    return all(
        re.search(rf"nx run {re.escape(project)}:{re.escape(target)}(\s|$)", commands)
        or any(f"-p {project}" in line for line in listed)
        for project in projects
    )


def assert_keys_match_the_jobs(workflow: str, jobs: dict[str, dict]):
    suites = job_suites(workflow)
    # The script names every job that is remembered, each by its id, and hashes the targets
    # the job's own steps run.
    assert set(suites) == set(jobs)
    for name, suite in suites.items():
        commands = nx_commands(jobs[name])
        # A Mac's key covers the actions that set a Mac up, and no other's.
        runs_on = str(jobs[name].get("runs-on", MAC_RUNNER if suite.get("onMac") else ""))
        assert (MAC_RUNNER in runs_on) == bool(suite.get("onMac")), name
        for target in suite["targets"]:
            assert runs_target(commands, suite.get("projects", []), target), (name, target)


def assert_looks_passes_up(job: dict, workflow: str):
    lookup = action_step(job, "job-passes")
    assert lookup["id"] == "passes"
    assert lookup["with"] == {"workflow": workflow}
    assert job["outputs"]["passes"] == "${{ steps.passes.outputs.passes }}"
    # Bun and the install come first, which the keys' script runs on.
    uses = [step.get("uses", "") for step in job["steps"]]
    assert any(
        action.endswith(("/bun-install", "/raven-native-select"))
        for action in uses[: uses.index(lookup["uses"])]
    )
