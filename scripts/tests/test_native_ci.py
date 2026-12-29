import json
import os
import re
import shlex
import subprocess
import tomllib
from pathlib import Path

import pytest
import yaml
from ci_workflows import (
    ACTIONS,
    APPLE_BUILD_JOB,
    APPLE_DEVICES,
    APPLE_E2E_JOB,
    CODEMAGIC_JOB,
    DEVICES,
    JOB_ACTIONS,
    JOB_PARTS,
    KEYS_JOB,
    MAC_BUILD_JOBS,
    MAC_JOB,
    NATIVE_JOBS,
    PROJECTS_JOB,
    PULL_REQUEST,
    ROOT,
    SUITE_ACTION,
    WINDOWS_JOB,
    WORKFLOWS,
    is_handed,
    load_action,
    load_workflow,
    needs_of,
    nx_commands,
    part_job,
    standard_checks,
)

from ci_devices import (
    build_env,
    build_key,
    build_name,
    devices,
    e2e_env,
    e2e_name,
)

MAIN = "e2e-tests.yml"
# Every job main's run starts with, so a "Release vX.Y.Z" commit runs none of them.
NOT_A_RELEASE = "${{ !startsWith(github.event.head_commit.message, 'Release v') }}"
# Each runner OS's one install in the pull request workflow, and its runner. macOS has none: a job
# of its own would wait in line for a Mac before any build could.
INSTALL_JOBS = {
    "install": "ubuntu-24.04",
    "install-windows": "windows-2025",
}
JOB_PASS = "${{ toJSON(fromJSON(needs.keys.outputs.passes || '{}')[github.job]) }}"
# The same for main's device jobs, read from the selection's answer.
E2E_PASS = "${{ toJSON(fromJSON(needs.select.outputs.passes || '{}')[github.job]) }}"
INSTALL_ACTION = "./.github/actions/bun-install"
NX_CACHE_ACTION = "./.github/actions/nx-remote-cache"
# Each workflow whose jobs run Nx, and its jobs that check the repo out but run no Nx.
NO_NX_JOBS = {
    PULL_REQUEST: {*INSTALL_JOBS, KEYS_JOB, CODEMAGIC_JOB},
    MAIN: {"select", CODEMAGIC_JOB},
    "app-caches.yml": {"android-avd"},
    "desktop-release.yml": {"publish", "homebrew"},
    "device-release.yml": set(),
    "testflight-release.yml": {"friends"},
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
EARLIER_ACTION = "./.github/actions/earlier-work"
REMEMBER_ACTION = "./.github/actions/remember-pass"
# The Apple TV's remote test project, and how a build asks an earlier run for it, only where the
# device has one.
TEST_PROJECT = "${{ env.APP_ARTIFACT }}-test-project"
OPTIONAL_TEST_PROJECT = (
    "${{ env.APP_TEST_PROJECT == 'true' && format('{0}-test-project', env.APP_ARTIFACT) || '' }}"
)
MAC_PLAYBACK_ACTION = "raven-mac-playback"
# A build action's reading of the pass it was handed: whether an earlier run passed, and which.
EARLIER_PASSED = "fromJSON(inputs.pass).passed"
EARLIER_RUN = "fromJSON(inputs.pass).run"
GROUPS = ("app", "music", "desktop")
# The device jobs' one table (tooling/ci/devices.json): each device by its job id suffix.
DEVICE_TABLE = devices()
# Each device whose flows run on another device's build, and that device: an iPad runs the
# iPhone's simulator build.
SHARED_BUILDS = {
    device: facts["sharesBuildOf"]
    for device, facts in DEVICE_TABLE.items()
    if "sharesBuildOf" in facts
}
# Each Android device's end to end job; Apple's devices share one, a step for each suite.
DEVICE_E2E_JOBS = {
    f"e2e-{device}": facts["group"]
    for device, facts in DEVICE_TABLE.items()
    if device not in APPLE_DEVICES
}
# Each suite of the Apple job, by the entry it is remembered under.
APPLE_SUITES = [f"e2e-{device}" for device in APPLE_DEVICES]
# Each end to end job of one group, and that group.
E2E_JOBS = {
    **DEVICE_E2E_JOBS,
    "desktop-e2e": "desktop",
    "windows-e2e": "desktop",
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


def action_step(job: dict, action: str) -> dict:
    return next(step for step in job["steps"] if step.get("uses") == f"./.github/actions/{action}")


def step_pass(key: str) -> str:
    """The keys job's answer for one part of a job that builds its app in several."""
    return f"${{{{ toJSON(fromJSON(needs.keys.outputs.passes || '{{}}')['{key}']) }}}}"


def e2e_pass(key: str) -> str:
    """The selection's answer for one suite of the job that runs several."""
    return step_pass(key).replace("needs.keys", "needs.select")


def device_build(device: str) -> dict:
    """The job that builds a device, or the step of Apple's that does, given as a job."""
    jobs = load_workflow(PULL_REQUEST)["jobs"]
    if device in APPLE_DEVICES:
        return part_job(jobs[APPLE_BUILD_JOB], build_key(device))
    return jobs[build_key(device)]


def device_flows(device: str) -> dict:
    """The job that runs a device's flows, or the step of Apple's that does, given as a job."""
    jobs = load_workflow(MAIN)["jobs"]
    if device in APPLE_DEVICES:
        return part_job(jobs[APPLE_E2E_JOB], f"e2e-{device}")
    return jobs[f"e2e-{device}"]


def test_pull_requests_list_the_native_jobs_and_wait_for_them():
    workflow = load_workflow(PULL_REQUEST)
    jobs = workflow["jobs"]
    # Every native job is this workflow's own: none is a workflow called, which GitHub would list
    # as a group of jobs under the caller's name.
    assert set(jobs) == {
        *INSTALL_JOBS,
        KEYS_JOB,
        "standard-checks",
        PROJECTS_JOB,
        CODEMAGIC_JOB,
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
    assert set(complete["needs"]) == {
        *INSTALL_JOBS,
        KEYS_JOB,
        "standard-checks",
        PROJECTS_JOB,
        CODEMAGIC_JOB,
        *NATIVE_JOBS,
    }
    gate = complete["steps"][-1]
    assert gate["env"] == {"NEEDS": "${{ toJSON(needs) }}"}


def gate_of(**results: str) -> int:
    needs = {name.replace("_", "-"): {"result": result} for name, result in results.items()}
    gate = load_workflow(PULL_REQUEST)["jobs"]["checks-complete"]["steps"][-1]["run"]
    return subprocess.run(
        ["bash", "-e", "-c", gate],
        env={"PATH": os.environ["PATH"], "NEEDS": json.dumps(needs)},
        capture_output=True,
        check=False,
    ).returncode


def test_the_gate_passes_only_when_every_job_passed():
    assert gate_of(install="success", codemagic="success") == 0
    # Every job but a Mac's runs on every pull request, so a skipped one means a job it waits for
    # failed.
    assert gate_of(install="success", build_vega="skipped") != 0
    assert gate_of(install="success", codemagic="skipped") != 0
    assert gate_of(install="success", build_vega="failure") != 0
    assert gate_of(install="success", build_vega="cancelled") != 0
    # GitHub ends a job this way when it never found a runner for it.
    assert gate_of(install="success", build_vega="abandoned") != 0
    assert gate_of() != 0


@pytest.mark.parametrize("job_name", sorted(MAC_BUILD_JOBS))
def test_the_gate_lets_a_mac_job_be_skipped_only_when_codemagic_did_its_work(job_name: str):
    name = job_name.replace("-", "_")
    assert gate_of(codemagic="success", **{name: "skipped"}) == 0
    assert gate_of(codemagic="success", **{name: "failure"}) != 0
    assert gate_of(codemagic="success", **{name: "abandoned"}) != 0
    assert gate_of(codemagic="failure", **{name: "skipped"}) != 0


def test_a_pull_request_selects_nothing_and_runs_every_check_on_every_project():
    text = (WORKFLOWS / PULL_REQUEST).read_text()
    assert "affected" not in text
    assert "--exclude=" not in text
    assert "raven-native-select" not in text
    jobs = load_workflow(PULL_REQUEST)["jobs"]
    # GitHub's Mac jobs alone have a condition: what Codemagic handed over.
    conditions = {name: jobs[name]["if"] for name in NATIVE_JOBS if "if" in jobs[name]}
    assert conditions == {
        APPLE_BUILD_JOB: "needs.codemagic.outputs.apple == 'true'",
        MAC_JOB: is_handed("raven-mac"),
        "build-wren-mac": is_handed("wren-mac"),
    }


def earlier_download() -> dict:
    """The step that downloads what an earlier run made, which every native build's action asks first."""
    return load_action("earlier-work")["runs"]["steps"][0]


def test_an_earlier_run_s_artifacts_each_come_down_to_a_folder_of_their_own():
    # Every simulator build is a file of one name, and so is every remote test project.
    assert '--dir "$RUNNER_TEMP/earlier/$artifact"' in earlier_download()["run"]
    earlier = load_action("raven-app-build")["runs"]["steps"][0]
    artifacts = earlier["with"]["artifacts"].splitlines()
    assert artifacts
    assert all("env.APP_ARTIFACT" in artifact for artifact in artifacts)


@pytest.mark.parametrize(
    ("held", "is_reused"), [("app-abc tests-abc", True), ("app-abc", False), ("", False)]
)
def test_an_earlier_run_s_work_is_reused_only_when_every_artifact_came_down(
    tmp_path: Path, held: str, is_reused: bool
):
    # A stand-in for `gh run download <run> --repo <repo> --name <artifact> --dir <folder>`.
    gh = tmp_path / "gh"
    gh.write_text('#!/bin/bash\n[[ " $HELD " == *" $7 "* ]]\n')
    gh.chmod(0o755)
    output = tmp_path / "output"
    output.touch()
    subprocess.run(
        ["bash", "-eo", "pipefail", "-c", earlier_download()["run"]],
        env={
            "PATH": f"{tmp_path}:/usr/bin:/bin",
            "HELD": held,
            "ARTIFACTS": "app\ntests\n\n",
            "EARLIER_RUN": "7",
            "EARLIER_SHA": "abc",
            "GITHUB_REPOSITORY": "o/r",
            "GITHUB_OUTPUT": str(output),
            "RUNNER_TEMP": str(tmp_path),
        },
        capture_output=True,
        check=True,
    )
    assert output.read_text() == ("reused=true\n" if is_reused else "")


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
    job, restore, downloads, install, mark = load_action("bun-install")["runs"]["steps"]
    # A job whose steps are several actions installs in the first alone, which leaves a mark the
    # rest read. An install job only fills the cache, so it leaves none.
    marked = '"$RUNNER_TEMP/bun-installed"'
    assert marked in job["run"]
    assert mark["run"] == f"touch {marked}"
    assert mark["if"] == "inputs.prime != 'true'"
    first = "steps.job.outputs.installed != 'true'"
    assert "runner.os" in restore["with"]["key"]
    assert "node_modules" in restore["with"]["path"]
    # The cache's tar breaks the junctions Bun links a Windows install with, so a Windows job
    # restores Bun's downloads, which hold no links, and always installs from them.
    assert restore["if"] == f"runner.os != 'Windows' && {first}"
    assert downloads["if"] == f"runner.os == 'Windows' && {first}"
    assert "runner.os" in downloads["with"]["key"]
    assert "node_modules" not in downloads["with"]["path"]
    # Off Windows a restored node_modules installs nothing; on Windows an install job whose
    # lockfile Bun's downloads already hold installs nothing either.
    assert install["if"] == (
        "!(steps.job.outputs.installed == 'true' || steps.restore.outputs.cache-hit == 'true' ||"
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
        CODEMAGIC_JOB,
        APPLE_E2E_JOB,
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
    # Wren for Mac runs on every push, on Codemagic unless it was handed over.
    wren = workflow["jobs"]["wren-desktop-e2e"]
    assert wren["needs"] == ["select", CODEMAGIC_JOB]
    assert wren["if"] == f"${{{{ !cancelled() && {is_handed('wren-mac')} }}}}"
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
    if job_name == "desktop-e2e":
        # The Mac's waits to hear what Codemagic could not take too, which held the selection.
        assert job["needs"] == ["select", CODEMAGIC_JOB]
        assert job["if"] == f"${{{{ !cancelled() && {is_handed('raven-mac')} }}}}"
    else:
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


def test_apple_s_suites_share_one_mac_and_each_runs_whatever_became_of_the_last():
    job = load_workflow(MAIN)["jobs"][APPLE_E2E_JOB]
    assert job["needs"] == ["select", CODEMAGIC_JOB]
    # What Codemagic handed over, even when a suite it did run failed there.
    assert job["if"] == "${{ !cancelled() && needs.codemagic.outputs.apple == 'true' }}"
    checkout, cache, *steps = job["steps"]
    assert checkout["with"] == {"ref": "${{ github.sha }}"}
    assert cache["uses"] == NX_CACHE_ACTION
    # A suite, then its logs, before the next suite clears them.
    suites, logs = steps[::2], steps[1::2]
    assert [suite["id"] for suite in suites] == APPLE_SUITES
    for device, suite, log in zip(APPLE_DEVICES, suites, logs, strict=True):
        facts = DEVICE_TABLE[device]
        part = f"{facts['product']}-{facts['label']}".lower().replace(" ", "-")
        assert suite["if"] == f"${{{{ !cancelled() && {is_handed(part)} }}}}"
        outcome = f"steps.{suite['id']}.outcome"
        assert log["if"] == f"always() && ({outcome} == 'failure' || {outcome} == 'cancelled')"
        assert log["env"] == suite["env"]
        assert log["with"] == logs[0]["with"]
    # Every suite's own limit fits in the job's, and the job's in the six hours GitHub gives one.
    limits = [int(suite["timeout-minutes"]) for suite in suites]
    assert sum(limits) < int(job["timeout-minutes"]) <= 360


def test_an_apple_suite_clears_the_one_before_it_ahead_of_its_own_server():
    steps = load_action("raven-app-e2e")["runs"]["steps"]
    names = [step["name"] for step in steps]
    clear = names.index("🧹 Clear the suite before")
    assert clear < names.index("🗄️ Start the fixture server")
    assert steps[clear]["run"] == "bash scripts/clear_apple_suite.sh"


@pytest.mark.parametrize(
    ("dies_on", "is_cleared"), [("-TERM", True), ("-KILL", True), ("never", False)]
)
def test_clearing_a_suite_frees_the_fixture_s_port_and_drops_its_logs(
    tmp_path: Path, dies_on: str, is_cleared: bool
):
    # Stand-ins for the tools, so nothing on the machine running the test is stopped: a server that
    # listens until the signal it dies on.
    tools = {
        "pkill": f'echo "$*" >> "$CALLS"\n[ "$1" != {dies_on} ] || touch "$CALLS.dead"\n',
        "lsof": '[ -e "$CALLS.dead" ] || echo 41\n',
        "xcrun": 'echo "$*" >> "$CALLS"\n',
        "sleep": "",
    }
    for name, body in tools.items():
        (tmp_path / name).write_text(f"#!/bin/bash\n{body}")
        (tmp_path / name).chmod(0o755)
    logs = [tmp_path / ".maestro/tests/flow.log", tmp_path / "fixture.log"]
    kept = tmp_path / "maestro/bin/maestro"
    for path in (*logs, kept):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.touch()
    calls = tmp_path / "calls"
    result = subprocess.run(
        ["bash", str(ROOT / "scripts/clear_apple_suite.sh")],
        env={
            "PATH": f"{tmp_path}:/usr/bin:/bin",
            "HOME": str(tmp_path),
            "RUNNER_TEMP": str(tmp_path),
            "CALLS": str(calls),
        },
        capture_output=True,
        check=False,
    )
    assert (result.returncode == 0) == is_cleared
    assert "-f src/e2e/fixtureServer.ts" in calls.read_text()
    assert ("simctl shutdown all" in calls.read_text()) == is_cleared
    assert all(path.exists() != is_cleared for path in logs)
    assert kept.exists()


@pytest.mark.parametrize("job_name", [PROJECTS_JOB, *NATIVE_JOBS])
def test_every_build_cancels_a_failing_pull_request_run(job_name: str):
    job = load_workflow(PULL_REQUEST)["jobs"][job_name]
    assert job["steps"][-1] == CANCEL_STEP
    assert sum(step.get("name") == CANCEL_STEP["name"] for step in job["steps"]) == 1
    # The token a pull request's workflow hands out reads only, so each job asks to cancel.
    assert job["permissions"] == {"actions": "write", "contents": "read"}


@pytest.mark.parametrize(("job_name", "actions"), sorted(JOB_ACTIONS.items()))
def test_each_native_job_s_steps_live_in_actions(job_name: str, actions: list[str]):
    job = load_workflow(PULL_REQUEST)["jobs"][job_name]
    # The job does nothing else: a checkout of the commit its artifacts are named for, the Nx
    # remote cache, the actions, and the cancel.
    assert job["steps"][0]["with"] == {"ref": NATIVE_SHA}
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
    build = device_build(device)
    # Each build names its app, Raven or Wren, and its device, and builds as the table says.
    assert build["name"] == build_name(DEVICE_TABLE[device])
    assert build["env"] == build_env(DEVICE_TABLE[device])
    # Every device builds by the same action; only its `APP_*` variables differ.
    assert action_step(build, "raven-app-build")["with"] == {
        "sha": NATIVE_SHA,
        "node-version": "${{ env.APP_NODE_VERSION }}",
        "pass": step_pass(build_key(device)) if device in APPLE_DEVICES else JOB_PASS,
    }
    steps = load_action("raven-app-build")["runs"]["steps"]
    assert any(
        step.get("uses") == "actions/upload-artifact@v7" and step["with"]["name"] == HANDOFF
        for step in steps
    )
    assert ":e2e" not in build["env"]["APP_BUILD"]
    assert "APP_FLOWS" not in build["env"]
    assert device_flows(device)


@pytest.mark.parametrize("device", sorted(DEVICE_TABLE))
def test_each_device_s_flows_run_on_its_own_build_in_a_job_or_a_step_named_for_it(device: str):
    jobs = load_workflow(MAIN)["jobs"]
    built = SHARED_BUILDS.get(device, device)
    job, build = device_flows(device), device_build(built)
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
    # A device's build and its flows agree on the build that passes between them.
    assert all(job["env"][setting] == build["env"][setting] for setting in HANDOFF_SETTINGS)
    # The Siri Remote's flow reads the test project its build packed beside the app.
    assert (job["env"]["APP_SETUP"] == "tvos") == ("APP_TEST_PROJECT" in build["env"])
    # Every Android device's job is the same steps: the checkout, the cache, the action and the logs.
    is_grouped = device in APPLE_DEVICES
    assert is_grouped or job["steps"] == jobs["e2e-android-tv"]["steps"]
    assert action_step(job, "raven-app-e2e")["with"] == {
        "platform": facts["platform"] if is_grouped else "${{ env.APP_SETUP }}",
        "node-version": "${{ env.APP_NODE_VERSION }}",
        "sha": "${{ github.sha }}",
        "pass": e2e_pass(f"e2e-{device}") if is_grouped else E2E_PASS,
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
    job = load_workflow(PULL_REQUEST)["jobs"][MAC_JOB]
    assert job["runs-on"] == "xcode-27"
    assert action_step(job, action)["with"] == {"sha": NATIVE_SHA, "pass": step_pass(key)}
    # The native build uploads the handoff and the app reads this run's.
    assert any(
        step.get("uses") == handoff_action
        and step["with"]["name"] == "raven-native-handoff-${{ inputs.sha }}"
        for step in load_action(action)["runs"]["steps"]
    )


def test_the_mac_s_tests_run_with_its_build_and_its_suite_waits_for_main():
    test = action_step(load_workflow(PULL_REQUEST)["jobs"][MAC_JOB], "raven-mac-playback")
    e2e = load_workflow(MAIN)["jobs"]["desktop-e2e"]
    assert (test["name"], e2e["name"]) == (
        "🧪 Test Raven's player",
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
        *(
            WORKFLOWS / name
            for name in ("app-caches.yml", "device-release.yml", "testflight-release.yml")
        ),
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
        "wren-mac-app",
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
    assert set(named) >= {
        PULL_REQUEST,
        MAIN,
        "app-caches.yml",
        "device-release.yml",
        "testflight-release.yml",
    }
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
    script = (ROOT / "scripts/pack_apple_build.sh").read_text()
    pack = next(line for line in script.splitlines() if line.strip().startswith("tar -czf"))
    envs = [device_build(device)["env"] for device in DEVICES]
    remote = [env for env in envs if env.get("APP_TEST_PROJECT")]
    assert remote
    for env in remote:
        xcode = env.get("APP_XCODE_PROJECT", "Raven")
        pods = env.get("APP_PODS_TARGET", "raven")
        packed = pack.replace("${APP_PODS_TARGET:-raven}", pods).replace(
            "${APP_XCODE_PROJECT:-Raven}", xcode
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
    # every other device of its app, so two suites running one target would test one device and
    # restore the other. A simulator and an emulator each get their own name too, and their own
    # logs.
    envs = [device_flows(device)["env"] for device in DEVICE_TABLE]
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
    emulators = {
        device: (
            job["env"]["APP_AVD_TARGET"],
            job["env"]["APP_AVD_PROFILE"],
            job["env"]["APP_AVD_CAMERA"],
        )
        for device in DEVICE_TABLE
        if (job := device_flows(device))["env"]["APP_SETUP"] == "android-tv"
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


def test_main_finds_a_group_only_with_every_build_its_flows_read():
    jobs = load_workflow(MAIN)["jobs"]
    expected: dict[str, set[str]] = {group: set() for group in GROUPS}
    for device, facts in DEVICE_TABLE.items():
        env, group = device_flows(device)["env"], facts["group"]
        expected[group].add(env["APP_ARTIFACT"])
        if env["APP_SETUP"] == "tvos":
            expected[group].add(f"{env['APP_ARTIFACT']}-test-project")
    # The Mac's suite reads the native handoff, and the Windows one the libmpv and the addon.
    expected["desktop"] |= {"raven-native-handoff", "raven-native-win32-x64"}
    windows = action_step(load_workflow(PULL_REQUEST)["jobs"][WINDOWS_JOB], "raven-windows-native")
    assert windows["with"] == {"sha": NATIVE_SHA, "pass": step_pass("windows-native")}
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


def remembered(jobs: dict[str, dict]) -> dict[str, dict]:
    """What each entry of the keys' script stands for: a job, or one part of a job that does its work
    in several, given as a job of that part's step alone."""
    parts = {**JOB_PARTS, APPLE_E2E_JOB: APPLE_SUITES}
    held = {}
    for name, job in jobs.items():
        if name not in parts:
            held[name] = job
            continue
        held |= {key: part_job(job, key) for key in parts[name]}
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
            or step.get("if", "").startswith(("failure()", "always() && (steps."))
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
    # Codemagic's job looks each part's pass up itself (scripts/codemagic.py).
    outside = {"select", CODEMAGIC_JOB}
    jobs = {name: job for name, job in workflow["jobs"].items() if name not in outside}
    assert_keys_match_the_jobs(MAIN, remembered(jobs))
    for name, job in jobs.items():
        assert "select" in needs_of(job), name
        if name == APPLE_E2E_JOB:
            passes = [e2e_pass(suite) for suite in APPLE_SUITES]
            assert_the_action_skips_what_passed(job, name, "raven-app-e2e", passes)
            continue
        if name in DEVICE_E2E_JOBS:
            assert_the_action_skips_what_passed(job, name, "raven-app-e2e", [E2E_PASS])
            continue
        uses = {step.get("uses", "") for step in job["steps"]}
        action = (
            MAC_PLAYBACK_ACTION
            if f"./.github/actions/{MAC_PLAYBACK_ACTION}" in uses
            else SUITE_ACTION
        )
        assert_the_action_skips_what_passed(job, name, action, [E2E_PASS])


def test_the_earlier_work_is_never_this_run_s_own():
    # A run started again has lost the artifacts its attempt before uploaded.
    assert earlier_download()["if"] == f"{EARLIER_PASSED} && {EARLIER_RUN} != github.run_id"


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
        # Each job hands its action its own entry, or each of its actions its part's, and the
        # actions do the rest.
        entries = [step_pass(key) for key in JOB_PARTS[name]] if name in JOB_PARTS else [JOB_PASS]
        handed = [step for step in job["steps"] if "pass" in step.get("with", {})]
        assert [step["with"]["pass"] for step in handed] == entries, name
        actions |= {step["uses"].rsplit("/", 1)[1] for step in handed}
    for action in actions:
        spec = load_action(action)
        assert spec["inputs"]["pass"]["default"] == "null", action
        steps = spec["runs"]["steps"]
        uploads = [step for step in steps if step.get("uses") == "actions/upload-artifact@v7"]
        if uploads:
            # Asked first, for every artifact the job uploads and no other.
            earlier = steps[0]
            assert (earlier["id"], earlier["uses"]) == ("earlier", EARLIER_ACTION), action
            assert earlier["with"]["pass"] == "${{ inputs.pass }}", action
            uploaded = [
                upload["with"]["name"].removesuffix("-${{ inputs.sha }}") for upload in uploads
            ]
            asked = earlier["with"]["artifacts"].replace(OPTIONAL_TEST_PROJECT, TEST_PROJECT)
            assert asked.splitlines() == uploaded, action
        # An upload reads the earlier run's when it was reused, and every other step is skipped.
        guard = NOT_REUSED if uploads else NO_PASS_GIVEN
        for upload in uploads:
            assert "steps.earlier.outputs.reused == 'true' &&" in upload["with"]["path"], action
            # Nothing of the earlier run stops an upload: a run started again has lost the
            # artifacts its attempt before uploaded, so it builds and uploads them again.
            assert "earlier" not in upload.get("if", ""), action
        work = [
            step for step in steps if step not in uploads and step.get("uses") != EARLIER_ACTION
        ]
        assert all(step["if"].startswith(guard) for step in work), action
        # Its last step, so only a job whose every step passed is remembered.
        last = steps[-1]
        assert last["uses"] == REMEMBER_ACTION, action
        assert last["if"] == f"{guard} && fromJSON(inputs.pass).key", action
        assert last["with"]["key"] == "${{ fromJSON(inputs.pass).key }}", action
