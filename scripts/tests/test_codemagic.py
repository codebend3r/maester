"""codemagic.yaml holds all of the Macs' work, on one Xcode and GitHub's Node, GitHub starts it, and
no suite builds the app it tests."""

import re

import pytest
from ci_workflows import (
    APPLE_DEVICES,
    MAC_JOBS,
    MAC_WORKFLOW,
    PULL_REQUEST,
    ROOT,
    job_suites,
    load_action,
    load_codemagic,
    load_workflow,
    needs_of,
)

import mac_parts
from ci_devices import (
    MAIN,
    build_name,
    builds,
    devices,
    e2e_job,
    e2e_name,
    is_apple,
)
from codemagic_macs import KEY_GROUPS
from mac_parts import DESKTOP_RELEASE, STAGES, TESTFLIGHT, parts
from macs import JOB_LIMIT, MINUTE

WORKFLOWS = load_codemagic()["workflows"]
WORKFLOW_FILES = ROOT / ".github/workflows"
SUITES = {name: workflow for name, workflow in WORKFLOWS.items() if name.startswith("e2e-")}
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


def test_every_apple_device_has_a_workflow_for_its_suite_and_one_for_each_build():
    # Each is titled for which of the two it is, as its job on GitHub is.
    def titles(stage: str) -> dict[str, str]:
        return {
            workflow["environment"]["vars"]["CI_SCRIPT"]: workflow["name"]
            for name, workflow in WORKFLOWS.items()
            if name.startswith(f"{stage}-") and "CI_SCRIPT" in workflow["environment"]["vars"]
        }

    apple = [devices()[device] for device in APPLE_DEVICES]
    assert titles("e2e") == {device["script"]: e2e_name(device) for device in apple}
    built = [device for device in builds().values() if is_apple(device)]
    assert titles("build") == {device["script"]: build_name(device) for device in built}


@pytest.mark.parametrize("name", [PULL_REQUEST, MAIN])
def test_a_job_and_its_part_on_codemagic_have_one_title(name: str):
    jobs = load_workflow(name)["jobs"]
    for job, part in MAC_JOBS[name].items():
        assert WORKFLOWS[f"{STAGES[name]}-{part}"]["name"] == jobs[job]["name"], job


@pytest.mark.parametrize("part", DESKTOP)
def test_a_desktop_workflow_runs_every_target_it_is_remembered_for(part: str):
    for workflow, stage in STAGES.items():
        ran = nx_targets(script_text(WORKFLOWS[f"{stage}-{part}"]))
        for key in parts(workflow)[part]:
            suite = job_suites(workflow)[key]
            assert {f"{p}:{t}" for p in suite["projects"] for t in suite["targets"]} <= ran, key


def test_no_suite_builds_an_app():
    for name, workflow in SUITES.items():
        text = script_text(workflow)
        # Neither the step of a device's script that builds, nor the whole script, which would too.
        assert not re.search(r'"\$CI_SCRIPT"( (build|pods))?$', text, re.MULTILINE), name
        assert not re.search(r":(make|build:native|fetch:libmpv)\b|xcodebuild", text), name
        if name == "e2e-wren-mac":
            continue
        # The build it was given comes first, so a suite with none stops before it costs anything.
        assert "take_build.sh" in workflow["scripts"][1]["script"], name
    # Nx would build the engine before Raven's suite if it were let.
    assert "@raven/desktop:e2e --excludeTaskDependencies" in script_text(WORKFLOWS["e2e-raven-mac"])
    flows = (ROOT / "scripts/mac_flows.sh").read_text()
    assert re.findall(r'^(?:if )?bun ("[^"]+" ?\w*)', flows, re.MULTILINE) == [
        '"${CI_SCRIPT:?The root script of the device}" flows',
        '"$CI_SCRIPT" flows',
    ]
    for driver in ("local_ci_ios.sh", "local_ci_tvos.sh"):
        step = (ROOT / "scripts" / driver).read_text().split("step_flows() {")[1].split("\n}")[0]
        assert "job_step build" not in step, driver
        assert "job_step e2e" in step, driver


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
        assert workflow["max_build_duration"] * MINUTE < JOB_LIMIT, name


def test_every_workflow_checks_out_the_commit_github_named_first():
    for name, workflow in WORKFLOWS.items():
        assert 'git checkout --force --detach "$CI_SHA"' in workflow["scripts"][0]["script"], name


def test_every_workflow_is_one_github_starts():
    staged = {f"{stage}-{part}" for name, stage in STAGES.items() for part in parts(name)}
    assert set(WORKFLOWS) == {*staged, *RELEASES}


@pytest.mark.parametrize("name", [PULL_REQUEST, MAIN])
def test_every_part_of_the_macs_work_has_a_job_of_its_own(name: str):
    jobs = load_workflow(name)["jobs"]
    first = next(iter(MAC_JOBS[name]))
    for job_id, part in MAC_JOBS[name].items():
        job = jobs[job_id]
        # The job only waits, so it takes no Mac, and no other part's job holds it back.
        assert job["runs-on"] == "ubuntu-24.04"
        assert not set(needs_of(job)) & set(MAC_JOBS[name]), job_id
        assert job["env"]["MAC_PART"] == part
        assert job["steps"] == jobs[first]["steps"], job_id
    (step,) = [s for s in jobs[first]["steps"] if s.get("uses", "").endswith("/mac-part")]
    assert step["with"]["part"] == "${{ env.MAC_PART }}"
    assert step["with"]["workflow"] == name
    # Every key the job lookup makes for a Mac is one of a part's, and no other is.
    keys = {key for part in parts(name).values() for key in part}
    assert keys == {key for key, suite in job_suites(name).items() if "onMac" in suite}
    # Whatever became of the part, nothing is left running or in line.
    (stop,) = [step for step in jobs[first]["steps"] if step.get("if") == "always()"]
    assert stop["run"] == "python3 scripts/macs.py stop"
    # Without the token `gh` refuses, and the Mac GitHub lent runs on for nobody.
    assert stop["env"] == {"GH_TOKEN": "${{ github.token }}"}


def test_every_suite_is_given_the_build_of_the_pull_request():
    jobs = load_workflow(MAIN)["jobs"]
    groups = {e2e_job(key): devices()[key]["group"] for key in APPLE_DEVICES}
    for job, group in {**groups, "desktop-e2e": "desktop"}.items():
        assert jobs[job]["if"] == f"needs.select.outputs.{group}_selected == 'true'"
        assert jobs[job]["env"]["BUILD_RUN_ID"] == f"${{{{ needs.select.outputs.{group}_run }}}}"
        assert jobs[job]["env"]["BUILD_SHA"] == f"${{{{ needs.select.outputs.{group}_sha }}}}"
    assert "BUILD_SHA" not in jobs["wren-desktop-e2e"]["env"]


def test_a_github_mac_runs_what_codemagic_s_would():
    workflow = load_workflow(MAC_WORKFLOW)
    (job,) = workflow["jobs"].values()
    assert int(job["timeout-minutes"]) == max(w["max_build_duration"] for w in WORKFLOWS.values())
    (run,) = [step for step in job["steps"] if "github_mac.sh" in step.get("run", "")]
    assert set(run["env"]) == {
        "WORKFLOW",
        "CI_SHA",
        "CI_BUILD_RUN",
        "CI_BUILD_SHA",
        "GH_TOKEN",
    }
    # No secret but the cache's reaches it, so no release can run there.
    secrets = set(re.findall(r"secrets\.(\w+)", (WORKFLOW_FILES / MAC_WORKFLOW).read_text()))
    assert secrets == {"NX_CACHE_TOKEN"}


@pytest.mark.parametrize("name", sorted(KEY_GROUPS))
def test_a_release_starts_each_of_its_parts_at_the_tag(name: str):
    jobs = load_workflow(name)["jobs"].values()
    started = []
    for job in jobs:
        for step in job["steps"]:
            if not step.get("uses", "").endswith("/mac-part"):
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
                "run": "python3 scripts/macs.py stop",
            }
    assert sorted(started) == sorted(parts(name))


def test_only_a_release_s_workflow_reads_a_key():
    # The keys come by variable group alone, which codemagic_macs.py asks for on a release.
    for name, workflow in WORKFLOWS.items():
        assert "groups" not in workflow["environment"], name
        reads = re.search(r"ASC_KEY|codemagic_signing", script_text(workflow))
        assert bool(reads) == (name in RELEASES), name


def test_every_artifact_is_packed_by_name_and_has_a_step_that_uploads_it():
    script = (ROOT / "scripts/mac_pack.sh").read_text()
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
        for step in load_action("mac-part")["runs"]["steps"]
    )
    every = [part for name in mac_parts.WORKFLOWS for part in parts(name).values()]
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
    given = re.findall(r"mac_setup\.sh (.+)", "\n".join(map(script_text, WORKFLOWS.values())))
    actions = {"nx-remote-cache", *" ".join(given).split()}
    assert actions == {"nx-remote-cache", "raven-maestro", "raven-native-toolchain"}
    for action in actions:
        (step,) = load_action(action)["runs"]["steps"]
        assert "run" in step, action
        # Nothing but GitHub fills an expression in.
        assert "${{" not in str(step), action
