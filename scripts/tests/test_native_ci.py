import json
import re
import shlex
import subprocess
import tomllib
from pathlib import Path

import pytest
import yaml

from ci_devices import (
    build_env,
    build_job,
    build_key,
    build_name,
    builds,
    devices,
    e2e_env,
    e2e_name,
    is_apple,
)

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github/workflows"
ACTIONS = ROOT / ".github/actions"
PULL_REQUEST = "pull-request-checks.yml"
MAIN = "e2e-tests.yml"
# Every job main's run starts with, so a "Release vX.Y.Z" commit runs none of them.
NOT_A_RELEASE = "${{ !startsWith(github.event.head_commit.message, 'Release v') }}"
# Each runner OS's one install in the pull request workflow, and its runner. macOS has none: a job
# of its own would wait in line for a Mac before any build could.
INSTALL_JOBS = {
    "install": "ubuntu-24.04",
    "install-windows": "windows-2025",
}
# The job that finds which native jobs already did their work, and each job's own entry in its
# answer, which the job hands its action. A Mac job holds several builds, so each of its steps
# names its own entry (`step_pass`).
KEYS_JOB = "keys"
JOB_PASS = "${{ toJSON(fromJSON(needs.keys.outputs.passes || '{}')[github.job]) }}"
# The same for main's device jobs, read from the selection's answer.
E2E_PASS = "${{ toJSON(fromJSON(needs.select.outputs.passes || '{}')[github.job]) }}"
INSTALL_ACTION = "./.github/actions/bun-install"
NX_CACHE_ACTION = "./.github/actions/nx-remote-cache"
# Each workflow whose jobs run Nx, and its jobs that check the repo out but run no Nx.
NO_NX_JOBS = {
    PULL_REQUEST: {*INSTALL_JOBS, KEYS_JOB},
    MAIN: {"select"},
    "app-caches.yml": {"android-avd"},
    "desktop-release.yml": {"publish", "homebrew"},
    "device-release.yml": set(),
    "sparrow-evals.yml": set(),
}

SELECT_SCRIPT = "python3 scripts/select_native_checks.py"
# The script that makes the key each job is remembered under, the jobs it makes one for and
# what each runs, and a step's guard against a job that already passed: an action's, by the
# pass it was handed or by the earlier run's work it reused.
KEYS_SCRIPT = "tooling/ci/jobKeys.ts"
JOB_SUITES = ROOT / "tooling/ci/jobSuites.json"
NO_PASS_GIVEN = "fromJSON(inputs.pass).passed != true"
NOT_REUSED = "steps.earlier.outputs.reused != 'true'"
REMEMBER_ACTION = "./.github/actions/remember-pass"
# The action main's jobs that need no device run their suite through, and the one the Mac's
# Playwright suite shares with its pull request's player tests.
SUITE_ACTION = "e2e-suite"
MAC_PLAYBACK_ACTION = "raven-mac-playback"
# A build action's reading of the pass it was handed: whether an earlier run passed, and which.
EARLIER_PASSED = "fromJSON(inputs.pass).passed"
EARLIER_RUN = "fromJSON(inputs.pass).run"
GROUPS = ("app", "music", "desktop")
# The device jobs' one table (tooling/ci/devices.json): each device by its job id suffix.
DEVICE_TABLE = devices()
# Each device that builds an app of its own, and its group.
DEVICES = {device: facts["group"] for device, facts in builds().items()}
# Each device whose flows run on another device's build, and that device: an iPad runs the
# iPhone's simulator build.
SHARED_BUILDS = {
    device: facts["sharesBuildOf"]
    for device, facts in DEVICE_TABLE.items()
    if "sharesBuildOf" in facts
}
# Each device's end to end job.
DEVICE_E2E_JOBS = {f"e2e-{device}": facts["group"] for device, facts in DEVICE_TABLE.items()}
# Each Mac job of a pull request and the steps that do its work, in order, each by the entry it is
# remembered under. GitHub runs few Macs at a time, so a pull request asks for these three alone.
MAC_DESKTOP_JOB = "desktop"
MAC_JOBS = {
    **{
        job: [build_key(device) for device in DEVICES if build_job(device) == job]
        for job in ("build-ios", "build-tvos")
    },
    MAC_DESKTOP_JOB: ["desktop-native", "desktop-app", "desktop-test"],
}
# Each job that builds, each device's own or its platform's.
BUILD_JOBS = sorted({*map(build_job, DEVICES), "windows-native", MAC_DESKTOP_JOB})
# Each job that continues a native build in the same run, and the job it waits for.
FOLLOW_ON_JOBS = {"windows-app": "windows-native"}
# Each end to end job and its group.
E2E_JOBS = {
    **DEVICE_E2E_JOBS,
    "desktop-e2e": "desktop",
    "windows-e2e": "desktop",
}
# The native jobs a pull request lists: the builds and the tests. It selects nothing; main lists
# the selection alone.
NATIVE_JOBS = [*BUILD_JOBS, *FOLLOW_ON_JOBS]
# Each pull request native job that is more than a build of a device, and the actions that hold
# its steps, in order.
JOB_ACTIONS = {
    "windows-native": ["raven-windows-native"],
    "windows-app": ["raven-windows-app"],
    MAC_DESKTOP_JOB: ["raven-mac-native", "raven-mac-app", "raven-mac-playback"],
}
# What a device's two jobs must agree on to hand a build over.
HANDOFF_SETTINGS = ("APP_SETUP", "APP_PROJECT", "APP_ARTIFACT", "APP_BUNDLE")
# A build is uploaded under the commit it was built from, and read back under the commit of
# whichever run holds it: the merged pull request's, or the end to end run's own.
HANDOFF = "${{ env.APP_ARTIFACT }}-${{ inputs.sha }}"
FOUND_HANDOFF = "${{ env.APP_ARTIFACT }}-${{ env.BUILD_SHA }}"
NATIVE_SHA = "${{ env.NATIVE_BUILD_SHA }}"
# Each app's folder and its Nx project.
PROJECTS = {facts["dir"]: facts["project"] for facts in DEVICE_TABLE.values()}
PLAN_SCRIPT = ROOT / "scripts/plan_native_builds.sh"
FIND_SCRIPT = ROOT / "scripts/find_pr_builds.sh"
# Every row of the pull request's one matrix, by the name its job carries.
STANDARD_CHECK_NAMES = {
    "🏗️ Build every project",
    "🖌️ Gale",
    "🧹 Dead code",
    "🧼 Dead CSS",
    "🎨 Oxfmt",
    "🔦 Lighthouse Raven web",
    "🔦 Lighthouse Wren web",
    "♿ axe-core",
    "🌐 E2E Raven web",
    "🎵 E2E Wren web",
    "🏠 E2E maester.tv",
    "🧩 One command per script",
    "🟦 Oxlint",
    "🐍 Python lint",
    "🔤 Spellcheck",
    "🧪 Unit tests",
    "🧩 Type-check",
}
CANCEL_STEP = {
    "name": "🛑 Cancel the run",
    "if": "failure() && github.event_name == 'pull_request'",
    "continue-on-error": "true",
    "shell": "bash",
    "env": {"GH_TOKEN": "${{ github.token }}"},
    "run": "gh run cancel ${{ github.run_id }} --repo ${{ github.repository }}",
}


def load_workflow(name: str) -> dict:
    return yaml.load((WORKFLOWS / name).read_text(), Loader=yaml.BaseLoader)


def load_action(name: str) -> dict:
    return yaml.load((ACTIONS / name / "action.yml").read_text(), Loader=yaml.BaseLoader)


def standard_checks() -> list[dict]:
    """The rows of the pull request's `standard-checks` matrix."""
    return load_workflow(PULL_REQUEST)["jobs"]["standard-checks"]["strategy"]["matrix"]["check"]


def action_step(job: dict, action: str) -> dict:
    return next(step for step in job["steps"] if step.get("uses") == f"./.github/actions/{action}")


def step_pass(key: str) -> str:
    """The keys job's answer for one of the builds or checks a Mac job holds."""
    return f"${{{{ toJSON(fromJSON(needs.keys.outputs.passes || '{{}}')['{key}']) }}}}"


def device_build(device: str) -> dict:
    """The step that builds a device, with its name, its `APP_*` variables and the pass it takes.

    An Android device's are its job's; an Apple device shares its platform's job, so its step has
    its own."""
    job = load_workflow(PULL_REQUEST)["jobs"][build_job(device)]
    if not is_apple(DEVICE_TABLE[device]):
        step = action_step(job, "raven-app-build")
        return {**step, "name": job["name"], "env": job["env"], "pass": JOB_PASS}
    name = build_name(DEVICE_TABLE[device])
    step = next(step for step in job["steps"] if step["name"] == name)
    return {**step, "pass": step_pass(build_key(device))}


def test_pull_requests_list_the_native_jobs_and_wait_for_them():
    workflow = load_workflow(PULL_REQUEST)
    jobs = workflow["jobs"]
    # Every native job is this workflow's own: none is a workflow called, which GitHub would list
    # as a group of jobs under the caller's name.
    assert set(jobs) == {
        *INSTALL_JOBS,
        KEYS_JOB,
        "standard-checks",
        *NATIVE_JOBS,
        "checks-complete",
        "supabase",
        "smoke",
    }
    assert all("uses" not in jobs[job_name] for job_name in NATIVE_JOBS)
    # The builds are named for the head commit, and nothing diffs against the base.
    assert workflow["env"]["NATIVE_BUILD_SHA"] == "${{ github.event.pull_request.head.sha }}"
    assert "NATIVE_SELECT_BASE" not in workflow["env"]
    complete = jobs["checks-complete"]
    assert complete["name"] == "✅ Checks"
    assert set(complete["needs"]) == {*INSTALL_JOBS, KEYS_JOB, "standard-checks", *NATIVE_JOBS}
    gate = complete["steps"][-1]
    assert gate["env"] == {"ALL_RESULTS": "${{ join(needs.*.result, ' ') }}"}


def gate_of(results: str) -> int:
    gate = load_workflow(PULL_REQUEST)["jobs"]["checks-complete"]["steps"][-1]["run"]
    return subprocess.run(
        ["bash", "-e", "-c", gate],
        env={"PATH": "/usr/bin:/bin", "ALL_RESULTS": results},
        capture_output=True,
        check=False,
    ).returncode


def test_the_gate_passes_only_when_every_job_passed():
    # Every job runs on every pull request, so a skipped one means a job it waits for failed.
    assert gate_of("success success success") == 0
    assert gate_of("success skipped") != 0
    assert gate_of("success failure") != 0
    assert gate_of("success cancelled") != 0


def test_a_pull_request_selects_nothing_and_runs_every_check_on_every_project():
    text = (WORKFLOWS / PULL_REQUEST).read_text()
    assert "affected" not in text
    assert "--exclude=" not in text
    assert "raven-native-select" not in text
    jobs = load_workflow(PULL_REQUEST)["jobs"]
    assert all("if" not in jobs[job_name] for job_name in NATIVE_JOBS)


def test_a_pull_request_asks_for_three_macs_and_waits_in_line_for_them_once():
    # GitHub runs few Macs at a time and drops a job that waits too long, so everything a Mac does
    # for a pull request is in these jobs, and none of them waits for another Mac to finish first.
    jobs = load_workflow(PULL_REQUEST)["jobs"]
    macs = {name for name, job in jobs.items() if "macos" in job.get("runs-on", "")}
    assert macs == set(MAC_JOBS)
    for name, keys in MAC_JOBS.items():
        assert jobs[name]["needs"] == ["standard-checks", KEYS_JOB], name
        # A step for each build or check, each remembered by itself, so one app's change never
        # does the other's work again.
        handed = [
            step["with"]["pass"] for step in jobs[name]["steps"] if "pass" in step.get("with", {})
        ]
        assert handed == [step_pass(key) for key in keys], name


def test_a_mac_job_run_again_replaces_what_its_first_attempt_uploaded():
    # A job's first build uploads before its second runs, and an upload refuses a name the run
    # already holds, so a re-run after the second failed would fail on the first.
    for action in ("raven-app-build", "raven-mac-native", "raven-mac-app"):
        steps = load_action(action)["runs"]["steps"]
        uploads = [step for step in steps if step.get("uses") == "actions/upload-artifact@v7"]
        assert uploads, action
        assert all(step["with"]["overwrite"] == "true" for step in uploads), action


def test_two_apps_built_in_one_job_keep_their_earlier_builds_apart():
    # Both apps' builds are files of one name, so each app's come down to a folder of its own.
    steps = load_action("raven-app-build")["runs"]["steps"]
    earlier = [step for step in steps if step.get("id", "").startswith("earlier-")]
    assert earlier
    assert all(
        step["with"]["path"].startswith("${{ runner.temp }}/earlier/${{ env.APP_ARTIFACT }}/")
        for step in earlier
    )


def test_linux_and_windows_install_once_and_every_job_restores_its_os_s_install():
    jobs = load_workflow(PULL_REQUEST)["jobs"]
    for job_name, runner in INSTALL_JOBS.items():
        assert jobs[job_name]["runs-on"] == runner
        assert any(step.get("uses") == INSTALL_ACTION for step in jobs[job_name]["steps"])
    # Nothing but the shared action installs, and off Windows it installs only on a cache miss.
    paths = [WORKFLOWS / PULL_REQUEST, *ACTIONS.glob("*/action.yml")]
    installing = [
        path.relative_to(ROOT)
        for path in paths
        if "bun install --frozen-lockfile" in path.read_text()
    ]
    assert installing == [Path(".github/actions/bun-install/action.yml")]
    restore, downloads, install = load_action("bun-install")["runs"]["steps"]
    assert "runner.os" in restore["with"]["key"]
    assert "node_modules" in restore["with"]["path"]
    # The cache's tar breaks the junctions Bun links a Windows install with, so a Windows job
    # restores Bun's downloads, which hold no links, and always installs from them.
    assert restore["if"] == "runner.os != 'Windows'"
    assert downloads["if"] == "runner.os == 'Windows'"
    assert "runner.os" in downloads["with"]["key"]
    assert "node_modules" not in downloads["with"]["path"]
    # Off Windows a restored node_modules installs nothing; on Windows an install job whose
    # lockfile Bun's downloads already hold installs nothing either.
    assert install["if"] == (
        "!(steps.restore.outputs.cache-hit == 'true' ||"
        " (inputs.prime == 'true' && steps.downloads.outputs.cache-hit == 'true'))"
    )
    # An install job only fills the cache: a lockfile already installed is looked up, never
    # restored, so it downloads nothing.
    assert (
        restore["with"]["lookup-only"] == downloads["with"]["lookup-only"] == "${{ inputs.prime }}"
    )
    assert all(
        action_step(jobs[job_name], "bun-install")["with"] == {"prime": "true"}
        for job_name in INSTALL_JOBS
    )
    assert all(
        "prime" not in step.get("with", {})
        for job_name, job in jobs.items()
        if job_name not in INSTALL_JOBS
        for step in job.get("steps", [])
        if step.get("uses") == INSTALL_ACTION
    )
    # Each job waits for the install of the OS it runs on, itself or through the standard checks.
    assert jobs["standard-checks"]["needs"] == "install"
    assert jobs["supabase"]["needs"] == "install"
    for job_name in BUILD_JOBS:
        job = jobs[job_name]
        needs = job["needs"] if isinstance(job["needs"], list) else [job["needs"]]
        assert "standard-checks" in needs
        assert job["runs-on"] != "windows-2025" or "install-windows" in needs, job_name


def test_a_pull_request_holds_no_device_end_to_end_job_not_even_a_skipped_one():
    # A job a pull request skips is still listed on it, so its workflow holds none: the device
    # flows are main's alone. The browser suites are rows of the standard checks, not jobs.
    jobs = load_workflow(PULL_REQUEST)["jobs"]
    assert not any("e2e" in job_name for job_name in jobs)
    assert not any("E2E" in job.get("name", "") for job in jobs.values())
    text = (WORKFLOWS / PULL_REQUEST).read_text()
    assert "env.APP_FLOWS" not in text
    assert "maestro" not in text.lower()
    assert "env.APP_FLOWS" not in (ACTIONS / "raven-app-build/action.yml").read_text()


def test_a_pull_request_runs_every_browser_suite_as_a_check_it_must_pass():
    # Main's run alone let a stale browser test merge and fail every push after it, so each web
    # app's suite, and the static site's, is a standard check, which ✅ Checks waits for.
    suites = {check["name"]: check for check in standard_checks() if "e2e" in check["target"]}
    assert set(suites) == {"🌐 E2E Raven web", "🎵 E2E Wren web", "🏠 E2E maester.tv"}
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    assert {scripts[suite["script"]] for suite in suites.values()} == {
        "nx run @raven/web:e2e:browser",
        "nx run @wren/web:e2e:browser",
        "nx run @raven/splash:e2e:browser",
    }
    # The fixture server encodes its clips with ffmpeg, which the static site, with no server,
    # does not need; a failure keeps the app's traces.
    assert {name for name, suite in suites.items() if suite.get("ffmpeg") == "true"} == {
        "🌐 E2E Raven web",
        "🎵 E2E Wren web",
    }
    assert {suite["dir"]: suite["traces"] for suite in suites.values()} == {
        "apps/raven/web": "e2e-traces",
        "apps/wren/wren-web": "wren-e2e-traces",
        "apps/raven/splash": "splash-e2e-traces",
    }
    upload = next(
        step
        for step in load_workflow(PULL_REQUEST)["jobs"]["standard-checks"]["steps"]
        if step.get("name") == "📤 Upload the browser suite's traces"
    )
    assert upload["if"] == "failure() && matrix.check.target == 'e2e:browser'"
    assert upload["with"]["path"] == "${{ matrix.check.dir }}/test-results"
    for project in suites.values():
        targets = json.loads((ROOT / project["dir"] / "package.json").read_text())["nx"]["targets"]
        assert targets["e2e:browser"]["cache"] is True


def test_supabase_reserves_its_ports_before_any_network_activity():
    workflow = load_workflow("pull-request-checks.yml")
    first_step = workflow["jobs"]["supabase"]["steps"][0]
    command, port_range = first_step["run"].split("=", 1)
    assert command == "sudo sysctl -w net.ipv4.ip_local_reserved_ports"
    first, last = map(int, port_range.split("-"))
    config = tomllib.loads((ROOT / "apps/raven/supabase/config.toml").read_text())
    ports = {
        config["api"]["port"],
        config["db"]["port"],
        config["db"]["shadow_port"],
        config["local_smtp"]["port"],
    }
    assert ports <= set(range(first, last + 1))


def test_every_main_push_runs_the_end_to_end_jobs_without_cancellation():
    workflow = load_workflow(MAIN)
    assert workflow["on"] == {"push": {"branches": ["main"]}, "workflow_dispatch": ""}
    assert "concurrency" not in workflow
    assert workflow["permissions"]["actions"] == "write"
    assert set(workflow["jobs"]) == {
        "select",
        *E2E_JOBS,
        "web-e2e",
        "wren-web-e2e",
        "splash-e2e",
        "wren-desktop-e2e",
        "screen-tests",
    }
    assert all("uses" not in job for job in workflow["jobs"].values())
    # No base: the selection finds main's last green run.
    assert workflow["env"]["NATIVE_BUILD_SHA"] == "${{ github.sha }}"
    assert workflow["env"]["NATIVE_SELECT_BASE"] == ""
    assert "needs" not in workflow["jobs"]["select"]
    # Wren for Mac waits on the selection, so the graph draws it with the other apps' suites.
    assert workflow["jobs"]["wren-desktop-e2e"]["needs"] == "select"
    assert "if" not in workflow["jobs"]["wren-desktop-e2e"]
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
        assert web["if"] == NOT_A_RELEASE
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


def test_native_jobs_select_and_plan_their_groups_once():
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
    facts = [f"{group}_{fact}" for group in GROUPS for fact in ("selected", "build", "run", "sha")]
    # Every job reads the plan, never the selection or the lookup themselves.
    planned = {fact: f"${{{{ steps.plan.outputs.{fact} }}}}" for fact in facts}
    # Beside the plan, which jobs have already passed on what the commit holds.
    assert select["outputs"] == {**planned, "passes": "${{ steps.passes.outputs.passes }}"}
    action = load_action("raven-native-select")
    assert {name: output["value"] for name, output in action["outputs"].items()} == planned
    steps = {step["id"]: step for step in action["runs"]["steps"] if "id" in step}
    assert steps["select"]["run"] == SELECT_SCRIPT
    assert steps["select"]["env"]["NATIVE_BASE"] == "${{ inputs.base }}"
    assert steps["select"]["env"]["GH_TOKEN"] == "${{ github.token }}"
    # The lookup decides by the event whether there is a merged pull request to look for.
    assert "if" not in steps["find"]
    assert steps["find"]["env"]["EVENT"] == "${{ github.event_name }}"
    assert steps["find"]["run"] == 'bash scripts/find_pr_builds.sh >> "$GITHUB_OUTPUT"'
    assert steps["plan"]["run"] == 'bash scripts/plan_native_builds.sh >> "$GITHUB_OUTPUT"'
    assert "if" not in steps["plan"]
    for group in GROUPS:
        assert (
            steps["plan"]["env"][f"SELECTED_{group}"] == f"${{{{ steps.select.outputs.{group} }}}}"
        )
        assert steps["plan"]["env"][f"FOUND_{group}"] == f"${{{{ steps.find.outputs.{group} }}}}"


@pytest.mark.parametrize("name", [PULL_REQUEST, MAIN])
def test_every_job_reads_and_fills_the_nx_remote_cache(name: str):
    workflow = load_workflow(name)
    # Set once for the whole workflow, so no job, a new one included, builds without it.
    assert workflow["env"]["NX_CACHE_URL"] == "${{ vars.NX_CACHE_URL }}"
    assert workflow["env"]["NX_CACHE_TOKEN"] == "${{ secrets.NX_CACHE_TOKEN }}"
    assert all("NX_CACHE_TOKEN" not in job.get("env", {}) for job in workflow["jobs"].values())


@pytest.mark.parametrize("name", sorted(NO_NX_JOBS))
def test_every_nx_job_checks_the_remote_cache_right_after_its_checkout(name: str):
    # Nx fails a run whose remote cache is unreachable, so each job that runs Nx asks first,
    # before any step that could start Nx. A job that runs no Nx skips it.
    jobs = load_workflow(name)["jobs"]
    for job_id, job in jobs.items():
        steps = job.get("steps", [])
        checkouts = [
            index
            for index, step in enumerate(steps)
            if step.get("uses", "").startswith("actions/checkout@")
            and "repository" not in step.get("with", {})
        ]
        if not checkouts or job_id in NO_NX_JOBS[name]:
            continue
        after = steps[checkouts[0] + 1] if checkouts[0] + 1 < len(steps) else {}
        assert after.get("uses") == NX_CACHE_ACTION, f"{name} {job_id}"
        assert all(step.get("uses") != NX_CACHE_ACTION for step in steps[: checkouts[0]])


def test_nx_cloud_is_gone():
    # Nx turns to Nx Cloud whenever nx.json names a workspace or the env holds its token, and
    # then never reads the self-hosted cache.
    assert "nxCloudId" not in json.loads((ROOT / "nx.json").read_text())
    files = [*WORKFLOWS.glob("*.yml"), *ACTIONS.glob("*/action.yml")]
    assert all("NX_CLOUD" not in path.read_text() for path in files)


@pytest.mark.parametrize("name", [PULL_REQUEST, MAIN])
def test_no_workflow_sets_what_the_selection_script_reads(name: str):
    # A workflow's env reaches every job, the tests' too, where it would stand in for a base.
    assert "NATIVE_BASE" not in load_workflow(name).get("env", {})


def test_native_jobs_have_no_matrix():
    jobs = load_workflow(PULL_REQUEST)["jobs"]
    assert all("strategy" not in jobs[job_name] for job_name in NATIVE_JOBS)


def test_main_has_no_matrix_at_all():
    assert all("strategy" not in job for job in load_workflow(MAIN)["jobs"].values())


def plan_of(env: dict[str, str]) -> dict[str, str]:
    result = subprocess.run(
        ["bash", str(PLAN_SCRIPT)],
        env={"PATH": "/usr/bin:/bin", "THIS_RUN": "20", "THIS_SHA": "main", **env},
        capture_output=True,
        text=True,
        check=True,
    )
    return dict(line.split("=", 1) for line in result.stdout.splitlines())


def test_a_selected_group_with_no_build_found_is_planned_as_one_to_build():
    plan = plan_of({"SELECTED_app": "true", "SELECTED_desktop": "false"})
    assert (plan["app_selected"], plan["app_build"]) == ("true", "true")
    assert (plan["app_run"], plan["app_sha"]) == ("20", "main")
    assert (plan["desktop_selected"], plan["desktop_build"]) == ("false", "false")
    # A group the selection said nothing of is neither selected nor built.
    assert (plan["music_selected"], plan["music_build"]) == ("false", "false")


def test_main_reads_a_found_group_from_the_pull_request_s_run_and_builds_the_rest():
    plan = plan_of(
        {
            "FOUND_RUN": "7",
            "FOUND_SHA": "head",
            "SELECTED_app": "true",
            "FOUND_app": "true",
            "SELECTED_music": "true",
            "SELECTED_desktop": "false",
            "FOUND_desktop": "true",
        }
    )
    assert (plan["app_selected"], plan["app_build"]) == ("true", "false")
    assert (plan["app_run"], plan["app_sha"]) == ("7", "head")
    # Selected but not found: built here, and read from this run.
    assert (plan["music_selected"], plan["music_build"]) == ("true", "true")
    assert (plan["music_run"], plan["music_sha"]) == ("20", "main")
    # Found but not selected: nothing runs for it.
    assert (plan["desktop_selected"], plan["desktop_build"]) == ("false", "false")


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


@pytest.mark.parametrize(("job_name", "group"), sorted(E2E_JOBS.items()))
def test_end_to_end_jobs_wait_only_for_the_selection(job_name: str, group: str):
    job = load_workflow(MAIN)["jobs"][job_name]
    assert job["needs"] == "select"
    assert job["if"] == f"needs.select.outputs.{group}_selected == 'true'"
    # Main builds nothing, so a group the plan says to build has no build to test.
    assert job["env"]["BUILD_MISSING"] == f"${{{{ needs.select.outputs.{group}_build }}}}"
    action = next(
        name
        for name in ("raven-app-e2e", SUITE_ACTION, MAC_PLAYBACK_ACTION)
        if any(step.get("uses") == f"./.github/actions/{name}" for step in job["steps"])
    )
    steps = load_action(action)["runs"]["steps"]
    guard = next(step for step in steps if step["name"] == "🚫 No pull request build")
    assert guard["if"] == f"{NO_PASS_GIVEN} && env.BUILD_MISSING == 'true'"
    checkout = job["steps"][0]
    assert "exit 1" in guard["run"]
    # The flows are the pushed commit's, whichever commit the build is of.
    assert checkout["with"]["ref"] == "${{ github.sha }}"
    # Main cancels nothing: every push is tested to the end.
    assert all(step.get("name") != CANCEL_STEP["name"] for step in job["steps"])


@pytest.mark.parametrize(("job_name", "native_job"), sorted(FOLLOW_ON_JOBS.items()))
def test_follow_on_jobs_wait_for_their_native_build(job_name: str, native_job: str):
    job = load_workflow(PULL_REQUEST)["jobs"][job_name]
    # Beside its native build, the keys job, which says whether it already did its work.
    assert job["needs"] == [native_job, KEYS_JOB]
    # A skipped native build skips its follow-ons; a gate of their own would be a second truth.
    assert "if" not in job


@pytest.mark.parametrize("job_name", sorted(NATIVE_JOBS))
def test_every_native_job_cancels_a_failing_pull_request_run(job_name: str):
    job = load_workflow(PULL_REQUEST)["jobs"][job_name]
    assert job["steps"][-1] == CANCEL_STEP
    assert sum(step.get("name") == CANCEL_STEP["name"] for step in job["steps"]) == 1
    # The token a pull request's workflow hands out reads only, so each job asks to cancel.
    assert job["permissions"] == {"actions": "write", "contents": "read"}


@pytest.mark.parametrize(("job_name", "actions"), sorted(JOB_ACTIONS.items()))
def test_each_native_job_s_steps_live_in_actions(job_name: str, actions: list[str]):
    job = load_workflow(PULL_REQUEST)["jobs"][job_name]
    # A checkout, the Nx remote cache, the actions, and the cancel.
    assert [step.get("uses") for step in job["steps"]] == [
        "actions/checkout@v7",
        NX_CACHE_ACTION,
        *(f"./.github/actions/{action}" for action in actions),
        None,
    ]
    assert all(load_action(action)["runs"]["using"] == "composite" for action in actions)


def runs_of(steps: list[dict]) -> str:
    return "\n".join(step.get("run", "") + step.get("with", {}).get("script", "") for step in steps)


@pytest.mark.parametrize("device", sorted(DEVICES))
def test_each_device_is_built_by_a_job_or_a_step_named_for_it(device: str):
    job = load_workflow(PULL_REQUEST)["jobs"][build_job(device)]
    build = device_build(device)
    # Each build names its app, Raven or Wren, and its device, and builds as the table says.
    assert build["name"] == build_name(DEVICE_TABLE[device])
    assert build["env"] == build_env(DEVICE_TABLE[device])
    # Every device builds by the same action; only its `APP_*` variables differ.
    assert build["uses"] == "./.github/actions/raven-app-build"
    assert job["steps"][0]["with"] == {"ref": NATIVE_SHA}
    assert build["with"] == {
        "sha": NATIVE_SHA,
        "node-version": "${{ env.APP_NODE_VERSION }}",
        "pass": build["pass"],
    }
    # The job does nothing else: a checkout, the Nx remote cache, its builds, and the cancel.
    sharing = [other for other in DEVICES if build_job(other) == build_job(device)]
    assert [step.get("uses") for step in job["steps"]] == [
        "actions/checkout@v7",
        NX_CACHE_ACTION,
        *("./.github/actions/raven-app-build" for _ in sharing),
        None,
    ]
    steps = load_action("raven-app-build")["runs"]["steps"]
    assert any(
        step.get("uses") == "actions/upload-artifact@v7" and step["with"]["name"] == HANDOFF
        for step in steps
    )
    assert ":e2e" not in build["env"]["APP_BUILD"]
    assert "APP_FLOWS" not in build["env"]
    assert f"e2e-{device}" in load_workflow(MAIN)["jobs"]


@pytest.mark.parametrize("device", sorted(DEVICE_TABLE))
def test_each_device_s_flows_run_on_its_own_build_in_a_job_named_for_it(device: str):
    jobs = load_workflow(MAIN)["jobs"]
    built = SHARED_BUILDS.get(device, device)
    job, build = jobs[f"e2e-{device}"], device_build(built)
    facts = DEVICE_TABLE[device]
    assert job["name"] == e2e_name(facts)
    group = facts["group"]
    # The job runs the device the table names, on the build its plan found.
    assert job["env"] == {
        "BUILD_RUN_ID": f"${{{{ needs.select.outputs.{group}_run }}}}",
        "BUILD_MISSING": f"${{{{ needs.select.outputs.{group}_build }}}}",
        "BUILD_SHA": f"${{{{ needs.select.outputs.{group}_sha }}}}",
        **e2e_env(facts),
    }
    # A device's two jobs agree on the build that passes between them.
    assert all(job["env"][setting] == build["env"][setting] for setting in HANDOFF_SETTINGS)
    # The Siri Remote's flow reads the test project its build packed beside the app.
    assert (job["env"]["APP_SETUP"] == "tvos") == ("APP_TEST_PROJECT" in build["env"])
    # Every device's job is the same steps: the checkout, the cache, the action and the logs.
    assert job["steps"] == jobs["e2e-iphone"]["steps"]
    assert action_step(job, "raven-app-e2e")["with"] == {
        "platform": "${{ env.APP_SETUP }}",
        "node-version": "${{ env.APP_NODE_VERSION }}",
        "sha": "${{ github.sha }}",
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
    assert download["with"]["run-id"] == "${{ env.BUILD_RUN_ID }}"
    assert download["with"]["github-token"] == "${{ github.token }}"
    # The flows run here and nothing compiles here.
    assert "env.APP_FLOWS" in runs_of(steps)
    assert "APP_BUILD" not in job["env"]
    setup = next(step for step in steps if step.get("uses") == "./.github/actions/raven-app-setup")
    assert setup["with"]["compiles"] == "false"
    assert setup["with"]["project"] == "${{ env.APP_PROJECT }}"
    assert setup["with"]["platform"] == "${{ inputs.platform }}"
    # No step tells the platform by a variable left empty: it is the action's input.
    assert all("APP_BUNDLE != ''" not in step.get("if", "") for step in steps)
    assert all("APP_DRIVER" not in step.get("if", "") for step in steps)


@pytest.mark.parametrize(
    ("key", "action", "handoff_action"),
    [
        ("desktop-native", "raven-mac-native", "actions/upload-artifact@v7"),
        ("desktop-app", "raven-mac-app", "actions/download-artifact@v8"),
    ],
)
def test_the_mac_s_builds_build_the_named_commit_and_pass_the_handoff(
    key: str, action: str, handoff_action: str
):
    job = load_workflow(PULL_REQUEST)["jobs"][MAC_DESKTOP_JOB]
    assert job["runs-on"] == "macos-26"
    assert job["steps"][0]["with"] == {"ref": NATIVE_SHA}
    assert action_step(job, action)["with"] == {"sha": NATIVE_SHA, "pass": step_pass(key)}
    # The native build uploads the handoff and the app reads this run's.
    assert any(
        step.get("uses") == handoff_action
        and step["with"]["name"] == "raven-native-handoff-${{ inputs.sha }}"
        for step in load_action(action)["runs"]["steps"]
    )


def test_the_mac_s_tests_run_with_its_build_and_its_suite_waits_for_main():
    test = action_step(load_workflow(PULL_REQUEST)["jobs"][MAC_DESKTOP_JOB], "raven-mac-playback")
    e2e = load_workflow(MAIN)["jobs"]["desktop-e2e"]
    assert (test["name"], e2e["name"]) == (
        "🧪 Test Raven Mac player",
        "🎬 E2E Raven Mac desktop",
    )
    # The tests run on the native pieces this run built.
    assert "if" not in test
    assert test["with"] == {
        "target": "test:native",
        "build-run-id": "${{ github.run_id }}",
        "build-sha": NATIVE_SHA,
        "pass": step_pass("desktop-test"),
    }
    # Main's suite reads the handoff from whichever run holds it, and builds libmpv cold when the
    # cache has no entry, so it asks for the toolchain.
    assert action_step(e2e, "raven-mac-playback")["with"] == {
        "target": "e2e",
        "builds-native": "true",
        "build-run-id": "${{ needs.select.outputs.desktop_run }}",
        "build-sha": "${{ needs.select.outputs.desktop_sha }}",
        "pass": E2E_PASS,
    }
    steps = load_action("raven-mac-playback")["runs"]["steps"]
    toolchain = next(
        step for step in steps if step.get("uses") == "./.github/actions/raven-native-toolchain"
    )
    assert toolchain["if"] == f"{NO_PASS_GIVEN} && inputs.builds-native == 'true'"
    download = next(step for step in steps if step.get("uses") == "actions/download-artifact@v8")
    assert download["with"] == {
        "name": "raven-native-handoff-${{ inputs.build-sha }}",
        "run-id": "${{ inputs.build-run-id }}",
        "github-token": "${{ github.token }}",
        "path": "${{ runner.temp }}",
    }
    assert "bunx nx run @raven/desktop:${{ inputs.target }}" in runs_of(steps)
    # A pull request merges long after it was built, so the handoff outlives a day.
    upload = next(
        step
        for step in load_action("raven-mac-native")["runs"]["steps"]
        if step.get("with", {}).get("name") == "raven-native-handoff-${{ inputs.sha }}"
    )
    assert int(upload["with"]["retention-days"]) >= 14


def test_release_dry_runs_do_not_trigger_on_pull_requests():
    workflow = load_workflow("desktop-release.yml")
    assert set(workflow["on"]) == {"push", "workflow_dispatch"}
    assert "tags" in workflow["on"]["push"]


def test_local_desktop_e2e_downloads_main_native_handoffs():
    script = (ROOT / "scripts/ci_desktop_e2e.sh").read_text()
    assert "e2e-tests.yml pull-request-checks.yml" in script
    assert 'gh run list --workflow "$workflow"' in script


def test_main_warms_the_compile_caches_of_every_app_a_pull_request_builds():
    envs = [device_build(device)["env"] for device in DEVICES]
    built = {(env["APP_SETUP"], env["APP_PROJECT"]) for env in envs}
    caches = load_workflow("app-caches.yml")["jobs"]
    legs = [
        leg
        for job in ("build-apple", "build-android")
        for leg in caches[job]["strategy"]["matrix"]["platform"]
    ]
    assert {(leg["id"], leg["project"]) for leg in legs} == built
    # Each leg builds its own app, past Nx's cache, so the compile fills the caches it saves.
    assert all(leg["target"].startswith(PROJECTS[leg["project"]] + ":build:") for leg in legs)


def test_every_app_build_keys_its_caches_by_the_app():
    action = (ACTIONS / "raven-app-setup/action.yml").read_text()
    assert "format('{0}/package.json', inputs.project)" in action
    callers = [
        ACTIONS / "raven-app-build/action.yml",
        ACTIONS / "raven-app-e2e/action.yml",
        *(WORKFLOWS / name for name in ("app-caches.yml", "device-release.yml")),
    ]
    for path in callers:
        steps = yaml.load(path.read_text(), Loader=yaml.BaseLoader)
        text = str(steps)
        assert "./.github/actions/raven-app-setup" in text
        assert "'project':" in text, path


def test_every_apple_job_builds_and_tests_on_the_one_xcode():
    # A cached result is keyed on the Xcode that made it, so one action names it for every job.
    pinned = [
        path.relative_to(ROOT)
        for path in [*ACTIONS.glob("*/action.yml"), *WORKFLOWS.glob("*.yml")]
        if "Xcode_" in path.read_text()
    ]
    assert pinned == [Path(".github/actions/raven-xcode/action.yml")]
    for action in (
        "raven-app-setup",
        "raven-desktop-native",
        "raven-mac-app",
        "raven-mac-playback",
    ):
        assert "./.github/actions/raven-xcode" in (ACTIONS / action / "action.yml").read_text()


def test_every_workflow_installs_the_same_node():
    versions = {
        path.name: yaml.load(path.read_text(), Loader=yaml.BaseLoader)
        .get("env", {})
        .get("APP_NODE_VERSION")
        for path in WORKFLOWS.glob("*.yml")
    }
    named = {name: version for name, version in versions.items() if version is not None}
    assert set(named) >= {PULL_REQUEST, MAIN, "app-caches.yml", "device-release.yml"}
    assert len(set(named.values())) == 1, named


def test_a_release_builds_the_native_pieces_as_the_checks_do():
    release = (WORKFLOWS / "desktop-release.yml").read_text()
    assert "./.github/actions/raven-desktop-native" in release
    assert "./.github/actions/raven-windows-mpv" in release
    windows = load_action("raven-windows-native")["runs"]["steps"]
    assert any(step.get("uses") == "./.github/actions/raven-windows-mpv" for step in windows)


def test_every_remote_test_build_caches_what_its_pack_step_reads():
    # A build Nx restores from its cache leaves only its outputs on disk, so a folder the pack step
    # tars that the target does not save fails the job on every run with nothing to build.
    step = next(
        step
        for step in load_action("raven-app-build")["runs"]["steps"]
        if step.get("name") == "📦 Pack the remote test project"
    )
    envs = [device_build(device)["env"] for device in DEVICES]
    remote = [env for env in envs if env.get("APP_TEST_PROJECT")]
    assert remote
    for env in remote:
        xcode = env.get("APP_XCODE_PROJECT", "Raven")
        pods = env.get("APP_PODS_TARGET", "raven")
        packed = (
            step["run"]
            .replace("${APP_PODS_TARGET:-raven}", pods)
            .replace("${APP_XCODE_PROJECT:-Raven}", xcode)
        )
        # `tar -czf <archive> <path>...`: everything after the archive is packed.
        tarred = set(shlex.split(packed)[3:])
        package = json.loads((ROOT / env["APP_PROJECT"] / "package.json").read_text())
        outputs = {
            output.removeprefix("{projectRoot}/")
            for output in package["nx"]["targets"]["build:tvos"]["outputs"]
        }
        assert tarred <= outputs, (env["APP_PROJECT"], sorted(tarred - outputs))


def test_each_device_s_flows_are_a_target_of_their_own():
    # The Nx remote cache restores a target's pass by its inputs, which a device shares with
    # every other device of its app, so two jobs running one target would test one device and
    # restore the other. A simulator and an emulator each get their own name too, and their own
    # logs.
    jobs = load_workflow(MAIN)["jobs"]
    envs = [jobs[f"e2e-{device}"]["env"] for device in DEVICE_TABLE]
    for setting in ("APP_FLOWS", "APP_LOGS"):
        assert len({env[setting] for env in envs}) == len(envs), setting
    simulators = [env["APP_SIMULATOR"] for env in envs if "APP_SIMULATOR" in env]
    assert len(set(simulators)) == len(simulators)
    for env in envs:
        project, target = env["APP_FLOWS"].removeprefix("bunx nx run ").split(":", 1)
        folder = next(folder for folder, name in PROJECTS.items() if name == project)
        package = json.loads((ROOT / folder / "package.json").read_text())
        assert target in package["scripts"]
        assert target in package["nx"]["includedScripts"]
        assert package["nx"]["targets"][target]["cache"] is True


def test_each_android_job_boots_the_emulator_its_flows_need():
    jobs = load_workflow(MAIN)["jobs"]
    emulators = {
        device: (
            job["env"]["APP_AVD_TARGET"],
            job["env"]["APP_AVD_PROFILE"],
            job["env"]["APP_AVD_CAMERA"],
        )
        for device in DEVICE_TABLE
        if (job := jobs[f"e2e-{device}"])["env"]["APP_SETUP"] == "android-tv"
    }
    # A phone's back camera looks into the virtual scene, where the scan flows hang a TV's QR code.
    tv = ("android-tv", "tv_1080p", "none")
    phone = ("google_apis", "pixel_7", "virtualscene")
    assert emulators == {
        "android-tv": tv,
        "android-phone": phone,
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


def test_main_finds_a_group_only_with_every_build_its_flows_read():
    jobs = load_workflow(MAIN)["jobs"]
    expected: dict[str, set[str]] = {group: set() for group in GROUPS}
    for job_name, group in E2E_JOBS.items():
        env = jobs[job_name].get("env", {})
        if "APP_ARTIFACT" not in env:
            continue
        expected[group].add(env["APP_ARTIFACT"])
        if env["APP_SETUP"] == "tvos":
            expected[group].add(f"{env['APP_ARTIFACT']}-test-project")
    # The Mac's suite reads the native handoff, and the Windows one the libmpv and the addon.
    expected["desktop"] |= {"raven-native-handoff", "raven-native-win32-x64"}
    windows = action_step(
        load_workflow(PULL_REQUEST)["jobs"]["windows-native"], "raven-windows-native"
    )
    assert windows["with"] == {"sha": NATIVE_SHA, "pass": JOB_PASS}
    suite = action_step(jobs["windows-e2e"], SUITE_ACTION)["with"]
    assert {key: suite[key] for key in ("native-artifact", "native-run", "native-path")} == {
        "native-artifact": "raven-native-win32-x64-${{ needs.select.outputs.desktop_sha }}",
        "native-run": "${{ needs.select.outputs.desktop_run }}",
        "native-path": "libs/raven/mpv/resources/win32-x64",
    }
    download = next(
        step
        for step in load_action(SUITE_ACTION)["runs"]["steps"]
        if step.get("uses") == "actions/download-artifact@v8"
    )
    assert download["if"] == f"{NO_PASS_GIVEN} && inputs.native-artifact != ''"
    assert download["with"] == {
        "name": "${{ inputs.native-artifact }}",
        "run-id": "${{ inputs.native-run }}",
        "github-token": "${{ github.token }}",
        "path": "${{ inputs.native-path }}",
    }
    found = {
        group: set(names.split())
        for names, group in re.findall(
            r"if has ([^;]+); then\n\s+echo (\w+)=true", FIND_SCRIPT.read_text()
        )
    }
    assert found == expected


def test_the_standard_checks_run_every_check_at_once_and_cancel_on_a_failure():
    job = load_workflow(PULL_REQUEST)["jobs"]["standard-checks"]
    checks = standard_checks()
    assert {check["name"] for check in checks} == STANDARD_CHECK_NAMES
    assert "max-parallel" not in job["strategy"]
    assert job["strategy"]["fail-fast"] == "true"
    assert job["steps"][-1] == CANCEL_STEP
    # Lighthouse and the browser suites run on one web app a runner, through the root script that
    # names its cached Nx target; every other check runs on every project.
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    assert {scripts[check["script"]] for check in checks if check["target"] == "lighthouse"} == {
        "nx run @raven/web:lighthouse",
        "nx run @wren/web:lighthouse",
    }
    assert {check["target"] for check in checks if "script" in check} == {
        "lighthouse",
        "e2e:browser",
    }
    for project in ("apps/raven/web", "apps/wren/wren-web"):
        targets = json.loads((ROOT / project / "package.json").read_text())["nx"]["targets"]
        assert targets["lighthouse"]["cache"] is True


def test_android_releases_ship_wrens_tv_apk_beside_its_phone_apk():
    job = load_workflow("device-release.yml")["jobs"]["android"]
    wren = {
        apk["download"]: (apk["project"], apk["folder"], apk["target"])
        for apk in job["strategy"]["matrix"]["apk"]
        if apk["prefix"] == "wren"
    }
    assert wren == {
        "android.apk": ("@wren/app", "apps/wren/wren-app", "build:android"),
        "android-tv.apk": ("@wren/tv", "apps/wren/wren-tv", "build:android-tv"),
    }


def job_suites(workflow: str) -> dict[str, dict]:
    """Each job id the keys script names for a workflow, and what the script hashes for it."""
    return json.loads(JOB_SUITES.read_text())[workflow]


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


def remembered(jobs: dict[str, dict]) -> dict[str, dict]:
    """What each entry of the keys' script stands for: a job, or one of a Mac job's steps, given
    as a job of that step alone."""
    held = {}
    for name, job in jobs.items():
        if name not in MAC_JOBS:
            held[name] = job
            continue
        steps = [step for step in job["steps"] if "pass" in step.get("with", {})]
        for key, step in zip(MAC_JOBS[name], steps, strict=True):
            assert step["with"]["pass"] == step_pass(key), (name, key)
            held[key] = {"env": step.get("env", {}), "steps": [step]}
    return held


def nx_commands(job: dict) -> str:
    """Every Nx command a job runs, with each root script it calls read as its command."""
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    env = job.get("env", {})
    lines = [env.get("APP_FLOWS", ""), env.get("APP_BUILD", ""), *run_lines(job["steps"])]
    text = "\n".join(lines).replace('"$WEB_PROJECT"', env.get("WEB_PROJECT", ""))
    return re.sub(r"bun run (\S+)", lambda called: scripts.get(called[1], called[0]), text)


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


def test_the_lookup_makes_every_job_a_key_and_asks_the_cache():
    script = load_action("job-passes")["runs"]["steps"][0]
    assert script["env"]["WORKFLOW"] == "${{ inputs.workflow }}"
    assert f'bun {KEYS_SCRIPT} "$WORKFLOW"' in script["run"]
    # No cache or no keys leaves every job without one, so each runs in full.
    assert script["run"].count("echo 'passes={}' >> \"$GITHUB_OUTPUT\"") == 2
    # An entry holds the run that passed and the commit it named its artifacts for.
    remember = load_action("remember-pass")["runs"]["steps"][0]
    assert '--data "$GITHUB_RUN_ID $PASS_SHA"' in remember["run"]
    assert 'read -r run sha <<< "$entry"' in script["run"]


def assert_the_action_skips_what_passed(job: dict, name: str, action: str):
    """A job hands its pass to the one action that runs its suite, which skips every step on it."""
    handed = [step for step in job["steps"] if step.get("with", {}).get("pass") == E2E_PASS]
    assert [step["uses"] for step in handed] == [f"./.github/actions/{action}"], name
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
    assert_keys_match_the_jobs(MAIN, jobs)
    for name, job in jobs.items():
        assert job["needs"] == "select", name
        if name in DEVICE_E2E_JOBS:
            assert_the_action_skips_what_passed(job, name, "raven-app-e2e")
            continue
        uses = {step.get("uses", "") for step in job["steps"]}
        action = (
            MAC_PLAYBACK_ACTION
            if f"./.github/actions/{MAC_PLAYBACK_ACTION}" in uses
            else SUITE_ACTION
        )
        assert_the_action_skips_what_passed(job, name, action)


def test_a_native_job_that_already_built_publishes_the_earlier_build_again():
    jobs = load_workflow(PULL_REQUEST)["jobs"]
    keys = jobs[KEYS_JOB]
    assert_looks_passes_up(keys, PULL_REQUEST)
    # The keys are of the commit the native jobs build, and wait for no check.
    assert keys["needs"] == "install"
    assert keys["steps"][0]["with"] == {"ref": NATIVE_SHA}
    native = {name: jobs[name] for name in NATIVE_JOBS}
    assert_keys_match_the_jobs(PULL_REQUEST, remembered(native))
    actions = set()
    for name, job in native.items():
        assert KEYS_JOB in job["needs"], name
        # Each job hands its action its own entry, a Mac job one to each of its actions, and the
        # actions do the rest.
        entries = [step_pass(key) for key in MAC_JOBS[name]] if name in MAC_JOBS else [JOB_PASS]
        handed = [step for step in job["steps"] if step.get("with", {}).get("pass") in entries]
        assert [step["with"]["pass"] for step in handed] == entries, name
        actions |= {step["uses"].rsplit("/", 1)[1] for step in handed}
    for action in actions:
        spec = load_action(action)
        assert spec["inputs"]["pass"]["default"] == "null", action
        steps = spec["runs"]["steps"]
        uploads = [step for step in steps if step.get("uses") == "actions/upload-artifact@v7"]
        earlier = [step for step in steps if step.get("id", "").startswith("earlier-")]
        # One download of the earlier run's for each artifact the job uploads, none failing it.
        assert len(earlier) == len(uploads), action
        for step in earlier:
            assert step["uses"] == "actions/download-artifact@v8", action
            came_down = f"{EARLIER_PASSED} && {EARLIER_RUN} != github.run_id"
            assert step["if"].startswith(came_down), action
            assert step["continue-on-error"] == "true", action
            assert step["with"]["run-id"] == f"${{{{ {EARLIER_RUN} }}}}", action
            assert step["with"]["name"].endswith("-${{ fromJSON(inputs.pass).sha }}"), action
        # An upload reads the earlier run's when it was reused, and every other step is skipped.
        guard = NOT_REUSED if uploads else NO_PASS_GIVEN
        for upload in uploads:
            assert "steps.earlier.outputs.reused == 'true' &&" in upload["with"]["path"], action
            # Nothing of the earlier run stops an upload: a run started again has lost the
            # artifacts its attempt before uploaded, so it builds and uploads them again.
            assert "earlier" not in upload.get("if", ""), action
        if uploads:
            # Reused on what came down alone, never on the entry being this run's own.
            reuse = next(step for step in steps if step.get("id") == "earlier")
            assert "run_id" not in reuse["if"], action
            assert all(
                f"steps.{step['id']}.outcome == 'success'" in reuse["if"] for step in earlier
            ), action
        work = [
            step for step in steps if step not in uploads and "earlier" not in step.get("id", "")
        ]
        assert all(step["if"].startswith(guard) for step in work), action
        # Its last step, so only a job whose every step passed is remembered.
        last = steps[-1]
        assert last["uses"] == REMEMBER_ACTION, action
        assert last["if"] == f"{guard} && fromJSON(inputs.pass).key", action
        assert last["with"]["key"] == "${{ fromJSON(inputs.pass).key }}", action


# The Nx targets CI runs that never cache, each for a side effect a restore would skip or a
# result that has to name the commit it ran on.
UNCACHED_CI_TARGETS = {
    # Uploads to Google Play.
    "@raven/app:play:android",
    "@raven/app:play:android-tv",
    "@wren/app:play:android",
    "@wren/tv:play:android-tv",
    # Packaging: the installer is hundreds of MB, and storing and uploading it outlasted the
    # Windows app job's 30 minutes; nothing would read it, since each build bundles new native
    # pieces. A release's files are copied beside the native source bundle no task outputs.
    "@raven/desktop:make",
    "@raven/desktop:audit:bundle",
    "@raven/desktop:smoke:packaged",
    "@raven/desktop:release:assets",
    "@wren/desktop:make",
    # The source receipt names the commit built, which no file input carries.
    "@raven/mpv:build:native",
    # A server the suites run against, and production's daily health check.
    "@raven/server:serve:fixture",
    "@raven/supabase:check:production",
    # The hosted database: its keys, link, deploy, and the local stack's stop.
    "@raven/supabase:db:keys",
    "@raven/supabase:db:link",
    "@raven/supabase:db:stop",
    "@raven/supabase:deploy",
    "@raven/supabase:deploy:db",
}


def ci_nx_targets() -> set[str]:
    """Every `<project>:<target>` a workflow or an action runs, through a root script too."""
    text = "\n".join(
        path.read_text() for path in [*WORKFLOWS.glob("*.yml"), *ACTIONS.glob("*/action.yml")]
    )
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    run_scripts = [scripts.get(name, "") for name in re.findall(r"bun run ([\w:-]+)", text)]
    named = re.findall(r"(@[\w-]+/[\w-]+:[\w:-]+)", "\n".join([text, *run_scripts]))
    many = [
        f"{project}:{target}"
        for script in run_scripts
        for project, targets in re.findall(r"nx run-many -p (@[\w-]+/[\w-]+) -t ([\w: -]+)", script)
        for target in targets.split()
    ]
    return {*named, *many}


def test_every_nx_target_ci_runs_caches_but_the_ones_with_side_effects():
    defaults = json.loads((ROOT / "nx.json").read_text())["targetDefaults"]
    packages = {
        package["name"]: package
        for package in (
            json.loads(path.read_text())
            for path in [*ROOT.glob("apps/*/*/package.json"), *ROOT.glob("libs/*/*/package.json")]
        )
    }
    tasks = {
        (project, target)
        for project, target in (task.split(":", 1) for task in ci_nx_targets())
        if target in packages.get(project, {}).get("scripts", {})
    }
    uncached = {
        f"{project}:{target}"
        for project, target in tasks
        if packages[project]["nx"]
        .get("targets", {})
        .get(target, {})
        .get("cache", defaults.get(target, {}).get("cache", False))
        is not True
    }
    assert uncached == UNCACHED_CI_TARGETS


def test_a_release_audits_its_native_pieces_past_the_remote_cache():
    # A pull request's run writes the remote cache, so a release never restores an audit.
    runs = [
        step["run"]
        for job in load_workflow("desktop-release.yml")["jobs"].values()
        for step in job["steps"]
        if "-t audit:native " in step.get("run", "")
    ]
    assert runs == ["bunx nx run-many -p @raven/mpv -t audit:native test:native --skipRemoteCache"]
