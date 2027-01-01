"""The end to end suites on main: what each waits for, and the build it runs on."""

import json
import os
import re
import subprocess
from pathlib import Path

import pytest
from ci_workflows import (
    ANDROID_DEVICES,
    APPLE_DEVICES,
    CANCEL_STEP,
    DEVICE_TABLE,
    JOB_PASS,
    MAC_JOB,
    MAC_RUNNER,
    MAIN,
    NATIVE_SHA,
    NO_PASS_GIVEN,
    NX_CACHE_ACTION,
    PROJECTS,
    PULL_REQUEST,
    REMEMBER_ACTION,
    ROOT,
    SUITE_ACTION,
    WINDOWS_JOB,
    action_step,
    assert_keys_match_the_jobs,
    assert_looks_passes_up,
    device_build,
    device_flows,
    load_action,
    load_workflow,
    needs_of,
    nx_commands,
    remembered,
    runs_of,
    standard_checks,
    step_pass,
)

from ci_devices import (
    build_name,
    e2e_env,
    e2e_name,
    flows_command,
    is_apple,
)

# Every job main's run starts with, so a "Release vX.Y.Z" commit runs none of them.
NOT_A_RELEASE = "${{ !startsWith(github.event.head_commit.message, 'Release v') }}"
# Each suite's own entry in the selection's answer about what already passed.
E2E_PASS = "${{ toJSON(fromJSON(needs.select.outputs.passes || '{}')[github.job]) }}"
WREN_WEB_IF = (
    "${{ vars.WREN_E2E == 'on' && !startsWith(github.event.head_commit.message, 'Release v') }}"
)
SELECT_SCRIPT = "python3 scripts/select_native_checks.py"
GROUPS = ("app", "music", "desktop")
# Each end to end job that runs on a pull request's build: the group that selects it and the artifact
# it needs.
E2E_JOBS = {
    **{f"e2e-{key}": (facts["group"], facts["artifact"]) for key, facts in DEVICE_TABLE.items()},
    "desktop-e2e": ("desktop", "raven-native-handoff"),
    "windows-e2e": ("desktop", "raven-native-win32-x64"),
}
# The actions a device's suite runs through: Apple's on a Mac, Android's on Linux.
DEVICE_ACTIONS = {
    f"e2e-{key}": "raven-apple-e2e" if is_apple(facts) else "raven-app-e2e"
    for key, facts in DEVICE_TABLE.items()
}
# Wren's suites, which run only while the repository variable is on.
WREN_ON = "vars.WREN_E2E == 'on'"
WREN_JOBS = {
    *(f"e2e-{key}" for key, facts in DEVICE_TABLE.items() if facts["group"] == "music"),
    "wren-desktop-e2e",
    "wren-web-e2e",
}
# The suites that can run on Xcode Cloud: each one the repository variable lists does.
XCODE_CLOUD_JOBS = {"e2e-iphone", "e2e-ipad", "e2e-ipad-player"}

# What a device's two jobs must agree on to hand a build over.
HANDOFF_SETTINGS = ("APP_ARTIFACT",)
FOUND_RUN = "${{ fromJSON(inputs.builds).run }}"
FOUND_SHA = "fromJSON(inputs.builds).sha"
FOUND_HANDOFF = f"${{{{ env.APP_ARTIFACT }}}}-${{{{ {FOUND_SHA} }}}}"
# The selection's builds, which every suite that runs on one hands its action.
FOUND_BUILDS = "${{ needs.select.outputs.builds }}"
FIND_SCRIPT = ROOT / "scripts/find_pr_builds.sh"


def test_every_main_push_runs_the_end_to_end_jobs_without_cancellation():
    workflow = load_workflow(MAIN)
    assert workflow["on"] == {"push": {"branches": ["main"]}, "workflow_dispatch": ""}
    assert "concurrency" not in workflow
    assert workflow["permissions"]["actions"] == "write"
    assert set(workflow["jobs"]) == {
        "select",
        *E2E_JOBS,
        "wren-desktop-e2e",
        "web-e2e",
        "wren-web-e2e",
        "splash-e2e",
        "screen-tests",
    }
    assert all("uses" not in job for job in workflow["jobs"].values())
    # No base: the selection finds main's last green run.
    assert workflow["env"]["NATIVE_BUILD_SHA"] == "${{ github.sha }}"
    assert workflow["env"]["NATIVE_SELECT_BASE"] == ""
    assert "needs" not in workflow["jobs"]["select"]
    # The browser suites run here too, on every push, and Nx restores an unchanged pass. Each
    # job runs its own app's suite alone, through the one list of steps they share.
    browser_projects = {
        "web-e2e": "@raven/web",
        "wren-web-e2e": "@wren/web",
        "splash-e2e": "@raven/splash",
    }
    for name, project in browser_projects.items():
        web = workflow["jobs"][name]
        # Each waits on the selection, which says whether it has already passed.
        assert web["needs"] == "select"
        assert web["if"] == (WREN_WEB_IF if name in WREN_JOBS else NOT_A_RELEASE)
        assert web["env"]["WEB_PROJECT"] == project
        assert web["steps"] == workflow["jobs"]["web-e2e"]["steps"]
        assert (
            '-t e2e:browser -p "$WEB_PROJECT"' in action_step(web, SUITE_ACTION)["with"]["command"]
        )
    # The device apps' screen tests run here alone, on every push, never on a pull request.
    screens = workflow["jobs"]["screen-tests"]
    assert screens["needs"] == "select"
    assert screens["if"] == NOT_A_RELEASE
    assert "-t test:screens" in action_step(screens, SUITE_ACTION)["with"]["command"]
    assert all(check["target"] != "test:screens" for check in standard_checks())
    # The selection looks its last green run up under this workflow's file name.
    assert f"workflows/{MAIN}/runs" in (ROOT / "scripts/select_native_checks.py").read_text()


def test_wren_s_suites_alone_wait_for_their_switch():
    jobs = load_workflow(MAIN)["jobs"]
    # A condition with nothing of the status in it is skipped with the selection on a release.
    assert {name for name, job in jobs.items() if WREN_ON in job.get("if", "")} == WREN_JOBS
    assert {name for name, job in jobs.items() if "Wren" in job["name"]} == WREN_JOBS
    # Off in CI alone: every suite is still a target, with a root script to run it by hand.
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    assert {"wren:desktop:e2e", "wren:web:e2e"} <= set(scripts)
    assert {facts["script"] for facts in DEVICE_TABLE.values()} <= set(scripts)


def test_the_selection_says_what_a_push_affects_and_which_builds_there_are():
    select = load_workflow(MAIN)["jobs"]["select"]
    # The end to end jobs need it, so a release commit skips them with it.
    assert select["if"] == NOT_A_RELEASE
    # The run's commit (GITHUB_SHA), which the script diffs, with the history to do so.
    checkout = select["steps"][0]
    assert checkout["uses"] == "actions/checkout@v7"
    assert checkout["with"] == {"fetch-depth": "0"}
    plan = action_step(select, "raven-native-select")
    assert plan["id"] == "plan"
    assert plan["with"] == {"sha": NATIVE_SHA, "base": "${{ env.NATIVE_SELECT_BASE }}"}
    action = load_action("raven-native-select")
    found = {
        **{f"{group}_selected": f"steps.select.outputs.{group}" for group in GROUPS},
        "builds": "steps.find.outputs.builds || '{}'",
    }
    assert {name: output["value"] for name, output in action["outputs"].items()} == {
        name: f"${{{{ {value} }}}}" for name, value in found.items()
    }
    # Beside them, which jobs have already passed on what the commit holds.
    assert select["outputs"] == {
        **{name: f"${{{{ steps.plan.outputs.{name} }}}}" for name in found},
        "passes": "${{ steps.passes.outputs.passes }}",
    }
    steps = {step["id"]: step for step in action["runs"]["steps"] if "id" in step}
    assert steps["select"]["run"] == SELECT_SCRIPT
    assert steps["select"]["env"]["NATIVE_BASE"] == "${{ inputs.base }}"
    assert steps["select"]["env"]["GH_TOKEN"] == "${{ github.token }}"
    # The lookup decides by the event whether there is a pull request to look for.
    assert "if" not in steps["find"]
    assert steps["find"]["env"]["EVENT"] == "${{ github.event_name }}"
    assert steps["find"]["run"] == 'bash scripts/find_pr_builds.sh >> "$GITHUB_OUTPUT"'


def test_main_has_no_matrix_at_all():
    assert all("strategy" not in job for job in load_workflow(MAIN)["jobs"].values())


def test_the_lookup_names_each_build_the_pull_request_left(tmp_path: Path):
    # A stand-in for `gh api`, which answers as its `--jq` leaves each call.
    gh = tmp_path / "gh"
    gh.write_text(
        "#!/bin/bash\n"
        'case "$*" in\n'
        "  *commits/main/pulls*) echo '7 head' ;;\n"
        "  *check-runs*) echo 20 ;;\n"
        "  *artifacts*) printf 'raven-app-ios-simulator-head\\nraven-app-android-other\\n' ;;\n"
        "esac\n"
    )
    gh.chmod(0o755)
    git = tmp_path / "git"
    git.write_text("#!/bin/bash\nexit 1\n")
    git.chmod(0o755)
    result = subprocess.run(
        ["bash", str(FIND_SCRIPT)],
        env={
            "PATH": f"{tmp_path}:{os.environ['PATH']}",
            "EVENT": "push",
            "REPO": "o/r",
            "SHA": "main",
        },
        capture_output=True,
        text=True,
        check=True,
    )
    # Each without its commit, and none of another commit's.
    name, builds = result.stdout.strip().split("=", 1)
    assert name == "builds"
    assert json.loads(builds) == {"run": "20", "sha": "head", "names": ["raven-app-ios-simulator"]}


@pytest.mark.parametrize("event", ["workflow_dispatch", "pull_request"])
def test_the_lookup_never_fails_the_run_and_reads_the_pull_request_s_checks(event: str):
    script = FIND_SCRIPT.read_text()
    assert "set -e" not in script
    assert "check-runs" in script
    assert "CHECKS_JOB" in script
    # Not a push: nothing is found, with no call made.
    result = subprocess.run(
        ["bash", str(FIND_SCRIPT)],
        env={"PATH": "/usr/bin:/bin", "EVENT": event, "REPO": "o/r", "SHA": "main"},
        capture_output=True,
        text=True,
        check=True,
    )
    assert result.stdout == ""


def suite_action(job: dict) -> str:
    """The action that runs an end to end job's suite: the one its pass is handed to."""
    handed = next(step for step in job["steps"] if "pass" in step.get("with", {}))
    return handed["uses"].rsplit("/", 1)[1]


@pytest.mark.parametrize("job_name", sorted(E2E_JOBS))
def test_a_suite_waits_for_the_selection_alone_and_fails_at_once_without_its_build(job_name: str):
    group, artifact = E2E_JOBS[job_name]
    job = load_workflow(MAIN)["jobs"][job_name]
    # Every suite starts together: none waits for another, or for a build.
    assert job["needs"] == "select"
    selected = f"needs.select.outputs.{group}_selected == 'true'"
    assert job["if"] == (f"{WREN_ON} && {selected}" if job_name in WREN_JOBS else selected)
    # Its own build alone, so one that is missing fails no other suite.
    action = suite_action(job)
    handed = action_step(job, action)["with"]
    assert handed["builds"] == FOUND_BUILDS
    steps = load_action(action)["runs"]["steps"]
    guard = next(step for step in steps if step["name"] == "🚫 No pull request build")
    named, condition = {
        "raven-apple-e2e": (job.get("env", {}).get("APP_ARTIFACT"), "env.APP_ARTIFACT"),
        "raven-app-e2e": (job.get("env", {}).get("APP_ARTIFACT"), "env.APP_ARTIFACT"),
        "raven-mac-playback": ("raven-native-handoff", "'raven-native-handoff'"),
        SUITE_ACTION: (handed.get("native-artifact"), "inputs.native-artifact"),
    }[action]
    assert named == artifact
    assert guard["if"].startswith(NO_PASS_GIVEN)
    assert guard["if"].endswith(f"&& !contains(fromJSON(inputs.builds).names, {condition})")
    assert "exit 1" in guard["run"]
    # Before anything is set up.
    assert [step["name"] for step in steps[: steps.index(guard)]] in ([], ["⚡ Already passed"])
    # The flows are the pushed commit's, whichever commit the build is of.
    assert job["steps"][0]["with"]["ref"] == "${{ github.sha }}"
    # Main cancels nothing: every push is tested to the end.
    assert all(step.get("name") != CANCEL_STEP["name"] for step in job["steps"])


def test_a_suite_with_nothing_for_a_mac_to_do_takes_none():
    jobs = load_workflow(MAIN)["jobs"]
    macs = {name for name, job in jobs.items() if MAC_RUNNER in job["runs-on"]}
    apple = {f"e2e-{device}" for device in APPLE_DEVICES}
    assert macs == {*apple, "desktop-e2e", "wren-desktop-e2e"}
    for name in macs:
        idle = f"fromJSON(needs.select.outputs.passes || '{{}}')['{name}'].passed"
        if name in E2E_JOBS:
            artifact = E2E_JOBS[name][1]
            found = "fromJSON(needs.select.outputs.builds).names"
            listed = f"contains(fromJSON(vars.XCODE_CLOUD_E2E || '[]'), '{name}')"
            cloud = f"{listed} || " if name in XCODE_CLOUD_JOBS else ""
            idle = f"({cloud}{idle} || !contains({found}, '{artifact}'))"
        assert jobs[name]["runs-on"] == f"${{{{ {idle} && 'ubuntu-24.04' || '{MAC_RUNNER}' }}}}"


def test_a_suite_on_xcode_cloud_runs_nothing_here_and_leaves_no_branch():
    jobs = load_workflow(MAIN)["jobs"]
    # Their tokens alone can push the branch that is built.
    writers = {
        name for name, job in jobs.items() if job.get("permissions", {}).get("contents") == "write"
    }
    assert writers == XCODE_CLOUD_JOBS
    # A suite runs on one kind of Mac or the other, and on neither when it has passed or has no build.
    steps = {step.get("uses"): step for step in load_action("raven-apple-e2e")["runs"]["steps"]}
    assert steps["./.github/actions/raven-apple-flows"]["if"] == (
        f"{NO_PASS_GIVEN} && runner.os == 'macOS'"
    )
    assert steps["./.github/actions/raven-xcode-cloud"]["if"] == (
        f"{NO_PASS_GIVEN} && runner.os == 'Linux'"
    )
    # The branch goes however the build ended.
    delete = load_action("raven-xcode-cloud")["runs"]["steps"][-1]
    assert "--method DELETE" in delete["run"]
    assert delete["if"] == "always() && env.XCODE_CLOUD_BRANCH != ''"


def test_no_suite_builds_an_app():
    # A desktop suite bundles its page and its main process, which is no packaged app.
    builds_an_app = re.compile(r":(build:(ios|tvos|android)|make|fetch:libmpv|build:native)\b")
    for name, job in load_workflow(MAIN)["jobs"].items():
        assert not builds_an_app.search(nx_commands(job)), name
    # Nx would build the engine the suite's target depends on.
    commands = nx_commands(load_workflow(MAIN)["jobs"]["desktop-e2e"])
    assert "bunx nx run @raven/desktop:e2e --excludeTaskDependencies" in commands


def apple_env(facts: dict) -> dict[str, str]:
    """What an Apple device's build and suite each read: its root script and its build's artifact."""
    env = {"CI_SCRIPT": facts["script"], "APP_ARTIFACT": facts["artifact"]}
    return {**env, "APP_TEST_PROJECT": "true"} if facts["platform"] == "tvos" else env


@pytest.mark.parametrize("device", APPLE_DEVICES)
def test_each_apple_device_is_built_and_tested_by_jobs_named_for_it(device: str):
    facts = DEVICE_TABLE[device]
    owner = facts.get("sharesBuildOf", device)
    build, flows = device_build(owner), device_flows(device)
    assert build["name"] == build_name(DEVICE_TABLE[owner])
    assert build["runs-on"] == MAC_RUNNER
    assert build["env"] == apple_env(DEVICE_TABLE[owner])
    assert action_step(build, "raven-apple-build")["with"] == {
        "sha": NATIVE_SHA,
        "node-version": "${{ env.APP_NODE_VERSION }}",
        "pass": JOB_PASS,
    }
    assert flows["name"] == e2e_name(facts)
    assert flows["env"] == {**apple_env(facts), "APP_LOGS": facts["logs"]}
    # Every Apple device's job is the same steps.
    assert flows["steps"] == device_flows("iphone")["steps"]
    assert action_step(flows, "raven-apple-e2e")["with"] == {
        "node-version": "${{ env.APP_NODE_VERSION }}",
        "sha": "${{ github.sha }}",
        "builds": FOUND_BUILDS,
        "pass": E2E_PASS,
        "asc-key": "${{ secrets.ASC_KEY }}",
        "asc-key-id": "${{ secrets.ASC_KEY_ID }}",
        "asc-key-issuer-id": "${{ secrets.ASC_KEY_ISSUER_ID }}",
    }
    # The suite reads each artifact the build uploads, under the commit it was built from.
    made = load_action("raven-apple-build")["runs"]["steps"]
    read = load_action("raven-apple-flows")["runs"]["steps"]
    uploads = [s["with"]["name"] for s in made if s.get("uses", "").endswith("upload-artifact@v7")]
    downloads = [s["with"] for s in read if s.get("uses", "").endswith("download-artifact@v8")]
    assert [name.replace("inputs.sha", FOUND_SHA) for name in uploads] == [
        download["name"] for download in downloads
    ]
    assert all(download["run-id"] == FOUND_RUN for download in downloads)


@pytest.mark.parametrize("device", sorted(ANDROID_DEVICES))
def test_each_android_device_s_flows_run_on_its_own_build_in_a_job_named_for_it(device: str):
    jobs = load_workflow(MAIN)["jobs"]
    facts = DEVICE_TABLE[device]
    job, build = device_flows(device), device_build(facts.get("sharesBuildOf", device))
    assert job["name"] == e2e_name(facts)
    # The job runs the device the table names.
    assert job["env"] == e2e_env(facts)
    # A device's build and its flows agree on the build that passes between them.
    assert all(job["env"][setting] == build["env"][setting] for setting in HANDOFF_SETTINGS)
    # Every Android device's job is the same steps: the checkout, the cache, the action and the logs.
    assert job["steps"] == jobs["e2e-android-tv"]["steps"]
    assert action_step(job, "raven-app-e2e")["with"] == {
        "node-version": "${{ env.APP_NODE_VERSION }}",
        "sha": "${{ github.sha }}",
        "builds": FOUND_BUILDS,
        "pass": E2E_PASS,
    }
    steps = load_action("raven-app-e2e")["runs"]["steps"]
    # Read from the run that holds it, which the token lets another run's be.
    download = next(
        step
        for step in steps
        if step.get("uses") == "actions/download-artifact@v8"
        and step["with"]["name"] == FOUND_HANDOFF
    )
    assert download["with"]["run-id"] == FOUND_RUN
    assert download["with"]["github-token"] == "${{ github.token }}"
    # The flows run here and nothing compiles here.
    assert "env.APP_FLOWS" in runs_of(steps)
    assert "APP_BUILD" not in job["env"]
    setup = next(step for step in steps if step.get("uses") == "./.github/actions/raven-app-setup")
    assert setup["with"]["compiles"] == "false"
    assert setup["with"]["project"] == "${{ env.APP_PROJECT }}"


def test_local_desktop_e2e_downloads_main_native_handoffs():
    script = (ROOT / "scripts/ci_desktop_e2e.sh").read_text()
    assert "e2e-tests.yml pull-request-checks.yml" in script
    assert 'gh run list --workflow "$workflow"' in script


def test_each_device_s_flows_are_a_target_of_their_own():
    # The Nx remote cache restores a target's pass by its inputs, which a device shares with
    # every other device of its app, so two suites running one target would test one device and
    # restore the other. A simulator and an emulator each get their own name too, and their own
    # logs.
    flows = [
        flows_command(facts).removeprefix("bunx nx run ").split(":", 1)
        for facts in DEVICE_TABLE.values()
    ]
    for project, target in flows:
        assert flows.count([project, target]) == 1
        folder = next(folder for folder, name in PROJECTS.items() if name == project)
        package = json.loads((ROOT / folder / "package.json").read_text())
        assert target in package["scripts"]
        assert target in package["nx"]["includedScripts"]
        assert package["nx"]["targets"][target]["cache"] is True


def test_each_android_job_boots_the_emulator_its_flows_need():
    emulators = {
        device: (
            job["env"]["APP_AVD_TARGET"],
            job["env"]["APP_AVD_PROFILE"],
            job["env"]["APP_AVD_CAMERA"],
        )
        for device in ANDROID_DEVICES
        if (job := device_flows(device))
    }
    # A phone's back camera looks into the virtual scene, where the scan flows hang a TV's QR code.
    tv = ("android-tv", "tv_1080p", "none")
    phone = ("google_apis", "pixel_7", "virtualscene")
    assert emulators == {
        "android-tv": tv,
        "android-tv-player": tv,
        "android-phone": phone,
        "android-phone-player": phone,
        "wren-android": phone,
        "wren-android-tv": tv,
    }
    avd = next(
        step
        for step in load_action("raven-app-e2e")["runs"]["steps"]
        if step.get("uses") == "./.github/actions/raven-android-avd"
    )
    assert avd["with"] == {
        "target": "${{ env.APP_AVD_TARGET }}",
        "profile": "${{ env.APP_AVD_PROFILE }}",
        "camera": "${{ env.APP_AVD_CAMERA }}",
    }
    # Main saves a snapshot of each, and a snapshot supersedes only its own target's.
    legs = load_workflow("app-caches.yml")["jobs"]["android-avd"]["strategy"]["matrix"]["emulator"]
    assert {(leg["target"], leg["profile"], leg["camera"]) for leg in legs} == set(
        emulators.values()
    )
    key = next(
        step
        for step in load_action("raven-android-avd")["runs"]["steps"]
        if step.get("id") == "avd"
    )
    assert 'family="avd-v1-$TARGET-"' in key["run"]
    assert 'echo "supersedes=$family $key"' in key["run"]


def test_each_desktop_suite_reads_the_engine_its_pull_request_built():
    checks = load_workflow(PULL_REQUEST)["jobs"]
    jobs = load_workflow(MAIN)["jobs"]
    windows = action_step(checks[WINDOWS_JOB], "raven-windows-native")
    assert windows["with"] == {"sha": NATIVE_SHA, "pass": step_pass("windows-native")}
    suite = action_step(jobs["windows-e2e"], SUITE_ACTION)["with"]
    assert {key: suite[key] for key in ("builds", "native-artifact", "native-path")} == {
        "builds": FOUND_BUILDS,
        "native-artifact": "raven-native-win32-x64",
        "native-path": "libs/raven/mpv/resources/win32-x64",
    }
    download = next(
        step
        for step in load_action(SUITE_ACTION)["runs"]["steps"]
        if step.get("uses") == "actions/download-artifact@v8"
    )
    assert download["if"] == f"{NO_PASS_GIVEN} && inputs.native-artifact != ''"
    assert download["with"] == {
        "name": f"${{{{ inputs.native-artifact }}}}-${{{{ {FOUND_SHA} }}}}",
        "run-id": FOUND_RUN,
        "github-token": "${{ github.token }}",
        "path": "${{ inputs.native-path }}",
    }
    mac = action_step(checks[MAC_JOB], "raven-mac-native")
    assert mac["with"] == {"sha": NATIVE_SHA, "pass": step_pass("desktop-native")}
    download = next(
        step
        for step in load_action("raven-mac-playback")["runs"]["steps"]
        if step.get("uses") == "actions/download-artifact@v8"
    )
    assert download["with"]["name"] == f"raven-native-handoff-${{{{ {FOUND_SHA} }}}}"
    # The pull request's own check of the player reads it from its own run.
    check = action_step(checks[MAC_JOB], "raven-mac-playback")["with"]
    assert json.loads(check["builds"]) == {
        "run": "${{ github.run_id }}",
        "sha": NATIVE_SHA,
        "names": ["raven-native-handoff"],
    }


def assert_the_action_skips_what_passed(job: dict, name: str, action: str, passes: list[str]):
    """A job hands each suite's pass to the action that runs it, which skips every step on it."""
    handed = [step for step in job["steps"] if "pass" in step.get("with", {})]
    assert [step["with"]["pass"] for step in handed] == passes, name
    assert {step["uses"] for step in handed} == {f"./.github/actions/{action}"}, name
    # Only the checkout, the cache and a failure's uploads run outside it, none doing the work.
    for step in job["steps"]:
        if step in handed:
            continue
        uses = step.get("uses", "")
        assert (
            uses.startswith("actions/checkout@")
            or uses == NX_CACHE_ACTION
            or step.get("if", "").startswith("failure()")
        ), (name, step["name"])
    spec = load_action(action)
    assert spec["inputs"]["pass"]["default"] == "null", action
    *steps, last = spec["runs"]["steps"]
    # A notice that it passed before runs alone on a pass; every other step is skipped.
    for step in [step for step in steps if step["if"] != "fromJSON(inputs.pass).passed == true"]:
        assert step["if"].startswith((NO_PASS_GIVEN, "failure()")), (action, step["name"])
    # Its last step, so only a suite whose every step passed is remembered.
    assert last["uses"] == REMEMBER_ACTION, action
    assert last["if"] == f"{NO_PASS_GIVEN} && fromJSON(inputs.pass).key", action
    assert last["with"]["key"] == "${{ fromJSON(inputs.pass).key }}", action


def test_a_job_that_already_passed_runs_no_step():
    workflow = load_workflow(MAIN)
    assert_looks_passes_up(workflow["jobs"]["select"], MAIN)
    jobs = {name: job for name, job in workflow["jobs"].items() if name != "select"}
    assert_keys_match_the_jobs(MAIN, remembered(jobs))
    for name, job in jobs.items():
        assert "select" in needs_of(job), name
        action = DEVICE_ACTIONS.get(name, SUITE_ACTION)
        if name == "desktop-e2e":
            action = "raven-mac-playback"
        assert_the_action_skips_what_passed(job, name, action, [E2E_PASS])
