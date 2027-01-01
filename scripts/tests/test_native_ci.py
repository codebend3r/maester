"""The pull request's native jobs, and what every workflow's jobs share."""

import json
import os
import re
import subprocess
import tomllib
from pathlib import Path

import pytest
import yaml
from ci_workflows import (
    ACTIONS,
    ANDROID_DEVICES,
    CANCEL_STEP,
    DEVICE_TABLE,
    JOB_ACTIONS,
    JOB_PARTS,
    JOB_PASS,
    KEYS_JOB,
    MAIN,
    NATIVE_JOBS,
    NATIVE_SHA,
    NO_PASS_GIVEN,
    NX_CACHE_ACTION,
    PROJECTS,
    PROJECTS_JOB,
    PULL_REQUEST,
    REMEMBER_ACTION,
    ROOT,
    WORKFLOWS,
    action_step,
    assert_keys_match_the_jobs,
    assert_looks_passes_up,
    device_build,
    device_flows,
    load_action,
    load_workflow,
    remembered,
    standard_checks,
    step_pass,
)

from ci_devices import (
    build_env,
    build_name,
    builds,
)

# Each runner OS's one install in the pull request workflow, and its runner.
INSTALL_JOBS = {
    "install": "ubuntu-24.04",
    "install-windows": "windows-2025",
}
INSTALL_ACTION = "./.github/actions/bun-install"
# Each workflow whose jobs run Nx, and its jobs that check the repo out but run no Nx.
NO_NX_JOBS = {
    PULL_REQUEST: {*INSTALL_JOBS, KEYS_JOB},
    MAIN: {"select"},
    "app-caches.yml": {"android-avd"},
    "desktop-release.yml": {"publish", "homebrew"},
    "device-release.yml": set(),
    "sparrow-evals.yml": set(),
    "testflight-release.yml": {"friends"},
}
# The script that makes the key each job is remembered under, the jobs it makes one for and
# what each runs, and a step's guard against a job that already passed: an action's, by the
# pass it was handed or by the earlier run's work it reused.
KEYS_SCRIPT = "tooling/ci/jobKeys.ts"
NOT_REUSED = "steps.earlier.outputs.reused != 'true'"
EARLIER_ACTION = "./.github/actions/earlier-work"
# A build action's reading of the pass it was handed: whether an earlier run passed, and which.
EARLIER_PASSED = "fromJSON(inputs.pass).passed"
EARLIER_RUN = "fromJSON(inputs.pass).run"
# A build is uploaded under the commit it was built from, and read back under the commit of
# whichever run holds it: the merged pull request's, or the end to end run's own.
HANDOFF = "${{ env.APP_ARTIFACT }}-${{ inputs.sha }}"
# Every row of the pull request's one matrix, by the name its job carries.
STANDARD_CHECK_NAMES = {
    "🖌️ Gale",
    "🧹 Dead code",
    "🧼 Dead CSS",
    "🎨 Oxfmt",
    "🔦 Lighthouse Raven web",
    "🔦 Lighthouse Wren web",
    "🔦 Lighthouse maester.tv",
    "🔦 Lighthouse Sparrow web",
    "♿ axe-core",
    "🗣️ Screen reader",
    "🌐 E2E Raven web",
    "🏠 E2E maester.tv",
    "🧩 One command per script",
    "🟦 Oxlint",
    "🐍 Python lint",
    "🔤 Spellcheck",
    "🧪 Unit tests",
    "🧩 Type-check",
}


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
    assert gate_of(install="success", build_iphone="success") == 0
    # Every job runs on every pull request, so a skipped one means a job it waits for failed.
    assert gate_of(install="success", build_vega="skipped") != 0
    assert gate_of(install="success", build_iphone="skipped") != 0
    assert gate_of(install="success", build_vega="failure") != 0
    assert gate_of(install="success", build_vega="cancelled") != 0
    # GitHub ends a job this way when it never found a runner for it.
    assert gate_of(install="success", build_vega="abandoned") != 0
    assert gate_of() != 0


def test_a_pull_request_selects_nothing_and_runs_every_check_on_every_project():
    text = (WORKFLOWS / PULL_REQUEST).read_text()
    assert "affected" not in text
    assert "--exclude=" not in text
    assert "raven-native-select" not in text
    jobs = load_workflow(PULL_REQUEST)["jobs"]
    assert all("if" not in jobs[name] for name in NATIVE_JOBS)


def earlier_download() -> dict:
    """The step that downloads what an earlier run made, which every native build's action asks first."""
    return load_action("earlier-work")["runs"]["steps"][0]


def test_an_earlier_run_s_artifacts_each_come_down_to_a_folder_of_their_own():
    # Two builds can each be a file of one name.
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
    # Main's run alone let a stale browser test merge and fail every push after it, so Raven web's
    # suite and the static site's are standard checks, which ✅ Checks waits for. Wren's is off in CI.
    suites = {check["name"]: check for check in standard_checks() if "e2e" in check["target"]}
    assert set(suites) == {"🌐 E2E Raven web", "🏠 E2E maester.tv"}
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    assert {scripts[suite["script"]] for suite in suites.values()} == {
        "nx run @raven/web:e2e:browser",
        "nx run @raven/splash:e2e:browser",
    }
    # The fixture server encodes its clips with ffmpeg, which the static site, with no server,
    # does not need; a failure keeps the app's traces.
    assert {name for name, suite in suites.items() if suite.get("ffmpeg") == "true"} == {
        "🌐 E2E Raven web"
    }
    assert {suite["dir"]: suite["traces"] for suite in suites.values()} == {
        "apps/raven/web": "e2e-traces",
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


@pytest.mark.parametrize("device", sorted(key for key in builds() if key in ANDROID_DEVICES))
def test_each_android_device_is_built_by_a_job_named_for_it(device: str):
    build = device_build(device)
    # Each build names its app, Raven or Wren, and its device, and builds as the table says.
    assert build["name"] == build_name(DEVICE_TABLE[device])
    assert build["env"] == build_env(DEVICE_TABLE[device])
    # Every device builds by the same action; only its `APP_*` variables differ.
    assert action_step(build, "raven-app-build")["with"] == {
        "sha": NATIVE_SHA,
        "node-version": "${{ env.APP_NODE_VERSION }}",
        "pass": JOB_PASS,
    }
    steps = load_action("raven-app-build")["runs"]["steps"]
    assert any(
        step.get("uses") == "actions/upload-artifact@v7" and step["with"]["name"] == HANDOFF
        for step in steps
    )
    assert ":e2e" not in build["env"]["APP_BUILD"]
    assert "APP_FLOWS" not in build["env"]
    assert device_flows(device)


def test_release_dry_runs_do_not_trigger_on_pull_requests():
    workflow = load_workflow("desktop-release.yml")
    assert set(workflow["on"]) == {"push", "workflow_dispatch"}
    assert "tags" in workflow["on"]["push"]


def test_main_warms_the_compile_caches_of_every_app_a_pull_request_builds():
    envs = [device_build(key)["env"] for key in builds() if key in ANDROID_DEVICES]
    caches = load_workflow("app-caches.yml")["jobs"]
    legs = caches["build-android"]["strategy"]["matrix"]["platform"]
    assert {leg["project"] for leg in legs} == {env["APP_PROJECT"] for env in envs}
    # Each leg builds its own app, through its script, so the compile fills the caches it saves.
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


def test_a_release_builds_windows_native_pieces_as_the_checks_do():
    release = (WORKFLOWS / "desktop-release.yml").read_text()
    assert "./.github/actions/raven-windows-mpv" in release
    windows = load_action("raven-windows-native")["runs"]["steps"]
    assert any(step.get("uses") == "./.github/actions/raven-windows-mpv" for step in windows)


def test_a_release_builds_the_mac_s_native_pieces_as_the_checks_do():
    release = (WORKFLOWS / "desktop-release.yml").read_text()
    shared = "./.github/actions/raven-desktop-native"
    assert shared in release
    assert any(
        step.get("uses") == shared for step in load_action("raven-mac-native")["runs"]["steps"]
    )


def test_the_standard_checks_run_every_check_at_once_and_cancel_on_a_failure():
    job = load_workflow(PULL_REQUEST)["jobs"]["standard-checks"]
    checks = standard_checks()
    assert {check["name"] for check in checks} == STANDARD_CHECK_NAMES
    assert "max-parallel" not in job["strategy"]
    assert job["strategy"]["fail-fast"] == "true"
    assert job["steps"][-1] == CANCEL_STEP
    # Lighthouse and the browser suites run on one web app a runner, and the screen reader checks on
    # the React Native projects, through the root script that names their cached Nx targets; every
    # other check runs on every project.
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    assert {scripts[check["script"]] for check in checks if check["target"] == "lighthouse"} == {
        "nx run @raven/web:lighthouse",
        "nx run @wren/web:lighthouse",
        "nx run @raven/splash:lighthouse",
        "nx run @sparrow/web:lighthouse",
    }
    assert {check["target"] for check in checks if "script" in check} == {
        "lighthouse",
        "axe",
        "e2e:browser",
    }


def test_every_accessibility_check_runs_in_one_of_the_two_jobs():
    workspace = [
        json.loads(path.read_text())
        for pattern in ("apps/*/*/package.json", "libs/*/*/package.json", "scripts/package.json")
        for path in ROOT.glob(pattern)
    ]
    checked = [package for package in workspace if "axe" in package.get("scripts", {})]
    defaults = json.loads((ROOT / "nx.json").read_text())["targetDefaults"]
    assert all(defaults[target]["cache"] is True for target in ("axe", "axe:ci", "lighthouse"))
    native = json.loads((ROOT / "package.json").read_text())["scripts"]["native:axe"]
    # A browser's check has a script of its own for CI, whose report the job uploads.
    assert {package["name"] for package in checked if "axe:ci" not in package["scripts"]} == set(
        native.split("-p ")[1].split(",")
    )
    for package in checked:
        ran = {"axe", "axe:ci"} & set(package["scripts"])
        assert ran <= set(package["nx"]["includedScripts"]), package["name"]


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
            # An Apple TV's build alone has a second one, so its line is empty for the rest.
            asked = re.sub(
                r"\$\{\{ env.APP_TEST_PROJECT .*format\('\{0\}(-[\w-]+)', env.APP_ARTIFACT\).*",
                r"${{ env.APP_ARTIFACT }}\1",
                earlier["with"]["artifacts"],
            )
            assert asked.splitlines() == uploaded, action
        # An upload reads the earlier run's when it was reused, and every other step is skipped.
        guard = NOT_REUSED if uploads else NO_PASS_GIVEN
        for upload in uploads:
            assert "steps.earlier.outputs.reused == 'true' &&" in upload["with"]["path"], action
            # Nothing of the earlier run stops an upload: a run started again has lost the
            # artifacts its attempt before uploaded, so it builds and uploads them again.
            assert "earlier" not in upload.get("if", ""), action
        work = [
            step
            for step in steps
            if step not in uploads
            and step.get("uses") != EARLIER_ACTION
            and step["name"] != "⚡ Already passed"
        ]
        assert all(step["if"].startswith(guard) for step in work), action
        # Its last step, so only a job whose every step passed is remembered.
        last = steps[-1]
        assert last["uses"] == REMEMBER_ACTION, action
        assert last["if"] == f"{guard} && fromJSON(inputs.pass).key", action
        assert last["with"]["key"] == "${{ fromJSON(inputs.pass).key }}", action
