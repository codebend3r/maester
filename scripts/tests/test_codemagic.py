"""codemagic.yaml runs all of the Macs' work, on one Xcode and GitHub's Node, and GitHub starts it."""

import re

import pytest
from ci_workflows import (
    APPLE_DEVICES,
    CODEMAGIC_JOB,
    PULL_REQUEST,
    ROOT,
    job_suites,
    load_action,
    load_codemagic,
    load_workflow,
)

import codemagic
from ci_devices import MAIN, builds, devices, is_apple
from codemagic import DESKTOP_RELEASE, KEY_GROUPS, MINUTE, STAGES, TESTFLIGHT, parts

WORKFLOWS = load_codemagic()["workflows"]
RELEASES = [*parts(DESKTOP_RELEASE), *parts(TESTFLIGHT)]
DESKTOP = ["raven-mac", "wren-mac"]
# The root scripts a desktop workflow runs, as the Nx commands they are.
ROOT_SCRIPTS = {
    "bun run mpv:native": "bunx nx run-many -p @raven/mpv -t audit:native test:native",
    "bun run wren:desktop:e2e": "bunx nx run @wren/desktop:e2e",
}


def script_text(workflow: dict) -> str:
    text = "\n".join(step["script"] for step in workflow["scripts"])
    for script, command in ROOT_SCRIPTS.items():
        text = text.replace(script, command)
    return text


def nx_targets(text: str) -> set[str]:
    """Every `<project>:<target>` the commands run."""
    many = re.findall(r"nx run-many -p (\S+) -t ((?:[\w:]+ ?)+)", text)
    return {
        *re.findall(r"nx run (@[\w-]+/[\w-]+:[\w:]+)", text),
        *(f"{project}:{target}" for project, targets in many for target in targets.split()),
    }


def test_every_apple_device_has_a_workflow_that_runs_its_root_script():
    scripts = [
        workflow["environment"]["vars"]["CI_SCRIPT"]
        for name, workflow in WORKFLOWS.items()
        if name not in [*DESKTOP, *RELEASES]
    ]
    assert sorted(scripts) == sorted(devices()[device]["script"] for device in APPLE_DEVICES)


@pytest.mark.parametrize("part", DESKTOP)
def test_a_desktop_workflow_runs_every_target_it_is_remembered_for(part: str):
    ran = nx_targets(script_text(WORKFLOWS[part]))
    for workflow in (PULL_REQUEST, MAIN):
        for key in parts(workflow)[part]:
            suite = job_suites(workflow)[key]
            assert {f"{p}:{t}" for p in suite["projects"] for t in suite["targets"]} <= ran, key


def test_every_workflow_uses_one_xcode_and_github_s_node():
    # The Xcode is part of every Apple build's Nx key, so a second one would share no build.
    assert len({workflow["environment"]["xcode"] for workflow in WORKFLOWS.values()}) == 1
    node = load_workflow(PULL_REQUEST)["env"]["APP_NODE_VERSION"]
    for name, workflow in WORKFLOWS.items():
        environment = workflow["environment"]
        assert environment["node"] == node, name
        developer = f"/Applications/Xcode-{environment['xcode']}.app/Contents/Developer"
        assert environment["vars"]["DEVELOPER_DIR"] == developer, name


def test_only_github_starts_a_workflow_and_each_fits_codemagic_s_limit():
    # One Codemagic started by itself too would spend its minutes twice.
    for name, workflow in WORKFLOWS.items():
        assert "triggering" not in workflow, name
        assert workflow["max_build_duration"] <= 120, name
        assert workflow["max_build_duration"] * MINUTE < codemagic.JOB_LIMIT, name


def test_every_workflow_checks_out_the_commit_github_named_first():
    for name, workflow in WORKFLOWS.items():
        assert 'git checkout --force --detach "$CI_SHA"' in workflow["scripts"][0]["script"], name


def test_every_workflow_is_one_github_starts():
    assert set(WORKFLOWS) == {part for name in STAGES for part in parts(name)}


@pytest.mark.parametrize("name", [PULL_REQUEST, MAIN])
def test_github_hands_codemagic_every_part_of_the_macs_work(name: str):
    job = load_workflow(name)["jobs"][CODEMAGIC_JOB]
    # A Mac takes nothing here: the job waits on Linux.
    assert job["runs-on"] == "ubuntu-24.04"
    steps = [step for step in job["steps"] if step.get("uses", "").endswith("/codemagic")]
    assert [step["with"]["part"] for step in steps] == list(parts(name))
    # One that fails never keeps the next from running.
    assert all(step["if"].startswith("${{ !cancelled()") for step in steps)
    assert {step["with"]["workflow"] for step in steps} == {name}
    # Every key the job lookup makes for a Mac is one of a part's, and no other is.
    keys = {key for part in parts(name).values() for key in part}
    assert keys == {key for key, suite in job_suites(name).items() if "onCodemagic" in suite}
    # Whatever became of the parts, no build is left running.
    (stop,) = [step for step in job["steps"] if step.get("if") == "always()"]
    assert stop["run"] == "python3 scripts/codemagic.py stop"


@pytest.mark.parametrize("name", sorted(KEY_GROUPS))
def test_a_release_starts_each_of_its_parts_at_the_tag(name: str):
    jobs = load_workflow(name)["jobs"].values()
    started = []
    for job in jobs:
        for step in job["steps"]:
            if not step.get("uses", "").endswith("/codemagic"):
                continue
            legs = job.get("strategy", {}).get("matrix", {}).get("app")
            part = job["env"].get("MAC_PART", step["with"]["part"])
            started += [leg["part"] for leg in legs] if legs else [part]
            assert step["with"]["workflow"] == name
            assert step["with"]["tag"]
            # A release is never skipped for one that passed before.
            assert "passes" not in step["with"]
            assert job["steps"][-1] == {
                "name": "🛑 Stop the build",
                "if": "always()",
                "run": "python3 scripts/codemagic.py stop",
            }
    assert sorted(started) == sorted(parts(name))


def test_only_a_release_s_workflow_reads_a_key():
    # The keys come by variable group alone, which codemagic.py asks for on a release.
    for name, workflow in WORKFLOWS.items():
        assert "groups" not in workflow["environment"], name
        reads = re.search(r"ASC_KEY|codemagic_signing", script_text(workflow))
        assert bool(reads) == (name in RELEASES), name


def test_every_artifact_is_packed_by_name_and_has_a_step_that_uploads_it():
    script = (ROOT / "scripts/codemagic_pack.sh").read_text()
    # A device's comes from the device table, and an upload to TestFlight's from its workflow.
    named = [
        artifact
        for name in (PULL_REQUEST, DESKTOP_RELEASE)
        for part, keys in parts(name).items()
        if part in [*DESKTOP, *RELEASES]
        for made in keys.values()
        for artifact in made
    ]
    assert len(named) == 7
    assert all(f"pack {artifact} " in script for artifact in named)
    for part in parts(TESTFLIGHT):
        assert WORKFLOWS[part]["environment"]["vars"]["TESTFLIGHT_PART"] == part
    slots = sum(
        "upload-artifact" in step.get("uses", "")
        for step in load_action("codemagic")["runs"]["steps"]
    )
    every = [part for name in STAGES for part in parts(name).values()]
    assert slots >= max(sum(map(len, part.values())) for part in every)


def test_a_testflight_workflow_builds_the_app_it_is_named_for():
    sent = {
        (env["TESTFLIGHT_PROJECT"], env["TESTFLIGHT_FOLDER"], env["TESTFLIGHT_PLATFORM"])
        for part in parts(TESTFLIGHT)
        for env in [WORKFLOWS[part]["environment"]["vars"]]
    }
    assert sent == {
        (facts["project"], facts["dir"], facts["platform"])
        for facts in builds().values()
        if is_apple(facts)
    }


def test_every_action_the_setup_runs_is_one_script_step():
    given = re.findall(r"codemagic_setup\.sh (.+)", "\n".join(map(script_text, WORKFLOWS.values())))
    actions = {"nx-remote-cache", *" ".join(given).split()}
    assert actions == {"nx-remote-cache", "raven-maestro", "raven-native-toolchain"}
    for action in actions:
        (step,) = load_action(action)["runs"]["steps"]
        assert "run" in step, action
        # Nothing but GitHub fills an expression in.
        assert "${{" not in str(step), action
