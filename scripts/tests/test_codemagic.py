"""codemagic.yaml runs what GitHub's Mac jobs run, on the same Xcode and Node, and GitHub starts it."""

import re

import pytest
import yaml
from ci_workflows import (
    APPLE_DEVICES,
    CODEMAGIC_JOB,
    JOB_PARTS,
    MAC_BUILD_JOBS,
    MAC_JOB,
    PULL_REQUEST,
    ROOT,
    load_action,
    load_workflow,
    run_lines,
)

from ci_devices import MAIN, devices
from codemagic import BUILD_LIMIT, CHECKS, MINUTE, STAGES, parts

CODEMAGIC = yaml.load((ROOT / "codemagic.yaml").read_text(), Loader=yaml.SafeLoader)
WORKFLOWS = CODEMAGIC["workflows"]
# Each desktop app's workflow, and the GitHub jobs it does the work of.
DESKTOP = {
    "raven-mac": ((PULL_REQUEST, MAC_JOB), (MAIN, "desktop-e2e")),
    "wren-mac": ((PULL_REQUEST, "build-wren-mac"), (MAIN, "wren-desktop-e2e")),
}


def nx_lines(text: str) -> set[str]:
    """Every line that runs Nx, but one an action fills in from its inputs."""
    lines = {line.strip() for line in text.splitlines()}
    return {line for line in lines if re.match(r"(bunx nx|bun run) ", line) and "${{" not in line}


def script_text(workflow: dict) -> str:
    return "\n".join(step["script"] for step in workflow["scripts"])


def test_every_apple_device_has_a_workflow_that_runs_its_root_script():
    scripts = [
        workflow["environment"]["vars"]["CI_SCRIPT"]
        for name, workflow in WORKFLOWS.items()
        if name not in DESKTOP
    ]
    assert sorted(scripts) == sorted(devices()[device]["script"] for device in APPLE_DEVICES)


def test_the_desktop_workflows_run_the_desktop_jobs_commands():
    for name, jobs in DESKTOP.items():
        github = "\n".join(
            line
            for workflow, job in jobs
            for line in run_lines(load_workflow(workflow)["jobs"][job]["steps"])
        )
        assert nx_lines(script_text(WORKFLOWS[name])) == nx_lines(github), name


def test_every_workflow_uses_github_s_xcode_and_node():
    selected = load_action("raven-xcode")["runs"]["steps"][0]["run"]
    xcode = re.search(r"Xcode_([\d.]+)\.app", selected)[1]
    node = load_workflow(PULL_REQUEST)["env"]["APP_NODE_VERSION"]
    for name, workflow in WORKFLOWS.items():
        environment = workflow["environment"]
        assert (environment["xcode"], environment["node"]) == (xcode, node), name
        developer = f"/Applications/Xcode-{xcode}.app/Contents/Developer"
        assert environment["vars"]["DEVELOPER_DIR"] == developer, name


def test_only_github_starts_a_workflow_and_each_fits_codemagic_s_limit():
    # One Codemagic started by itself too would spend its minutes twice.
    for name, workflow in WORKFLOWS.items():
        assert "triggering" not in workflow, name
        assert workflow["max_build_duration"] <= 120, name
        assert workflow["max_build_duration"] * MINUTE < BUILD_LIMIT, name


def test_every_workflow_checks_out_the_commit_github_named_first():
    for name, workflow in WORKFLOWS.items():
        assert 'git checkout --force --detach "$CI_SHA"' in workflow["scripts"][0]["script"], name


def test_a_failed_step_is_the_commit_s_or_only_sets_the_mac_up():
    steps = {step["name"] for workflow in WORKFLOWS.values() for step in workflow["scripts"]}
    assert steps - CHECKS == {
        "📌 Check out the commit",
        "🧰 Set up the Mac",
        "📦 Install and build the libraries",
        "📦 Install",
        "📱 Boot the simulator",
        "📤 Pack the build for GitHub",
        "📱 Wait for the simulator to settle",
    }
    assert steps >= CHECKS


@pytest.mark.parametrize("name", sorted(STAGES))
def test_github_hands_codemagic_every_part_of_its_mac_jobs(name: str):
    jobs = load_workflow(name)["jobs"]
    job = jobs[CODEMAGIC_JOB]
    # A Mac takes nothing here: the job waits on Linux.
    assert job["runs-on"] == "ubuntu-24.04"
    steps = [step for step in job["steps"] if step.get("uses", "").endswith("/codemagic")]
    assert [step["with"]["part"] for step in steps] == list(parts(name))
    assert set(parts(name)) <= set(WORKFLOWS)
    # One that fails or is handed over never keeps the next from running.
    assert all(step["if"].startswith("${{ !cancelled()") for step in steps)
    assert {step["with"]["workflow"] for step in steps} == {name}
    # Every key a GitHub Mac job is remembered under is one of a part's.
    keys = {key for part in parts(name).values() for key in part}
    if name == PULL_REQUEST:
        held = {key for job in MAC_BUILD_JOBS & set(JOB_PARTS) for key in JOB_PARTS[job]}
        assert keys == {*held, "build-wren-mac"}
    else:
        suites = {f"e2e-{device}" for device in APPLE_DEVICES}
        assert keys == {*suites, "desktop-e2e", "wren-desktop-e2e"}
    # What each leaves behind, whatever became of it: no build running, and the handed parts.
    stop, handed = [step for step in job["steps"] if step.get("if") == "always()"]
    assert stop["run"].endswith("codemagic.py stop")
    assert (handed["id"], handed["run"]) == ("handed", "python3 scripts/codemagic.py handed")


def test_codemagic_uploads_every_artifact_github_s_mac_jobs_do():
    def uploads(action: str) -> set[str]:
        steps = load_action(action)["runs"]["steps"]
        names = [s["with"]["name"] for s in steps if "upload-artifact" in s.get("uses", "")]
        return {name.removesuffix("-${{ inputs.sha }}") for name in names}

    made = parts(PULL_REQUEST)
    mac = {artifact for key in made["raven-mac"].values() for artifact in key}
    assert mac == uploads("raven-mac-native") | uploads("raven-mac-app")
    assert {a for key in made["wren-mac"].values() for a in key} == uploads("wren-mac-app")
    # Each is packed by name on Codemagic, and the action has a step for each.
    script = (ROOT / "scripts/codemagic_pack.sh").read_text()
    assert all(f"pack {artifact} " in script for artifact in mac | uploads("wren-mac-app"))
    steps = load_action("codemagic")["runs"]["steps"]
    slots = sum("upload-artifact" in step.get("uses", "") for step in steps)
    assert slots >= max(sum(map(len, part.values())) for part in made.values())


def test_every_action_the_setup_runs_is_one_script_step():
    given = re.findall(r"codemagic_setup\.sh (.+)", "\n".join(map(script_text, WORKFLOWS.values())))
    actions = {"nx-remote-cache", *" ".join(given).split()}
    assert actions == {"nx-remote-cache", "raven-maestro", "raven-native-toolchain"}
    for action in actions:
        (step,) = load_action(action)["runs"]["steps"]
        assert "run" in step, action
        # Nothing but GitHub fills an expression in.
        assert "${{" not in str(step), action
