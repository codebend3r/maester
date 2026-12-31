"""Every app is built by a job of its own; no build job waits for another, no suite builds an app,
and Nx keeps every build and every end to end suite's pass."""

import json
import re
import subprocess

import pytest
from ci_workflows import (
    ACTIONS,
    JOB_ACTIONS,
    KEYS_JOB,
    MAC_RUNNER,
    NATIVE_JOBS,
    PROJECTS_JOB,
    PULL_REQUEST,
    ROOT,
    WORKFLOWS,
    load_action,
    load_workflow,
    needs_of,
    nx_commands,
    standard_checks,
)


@pytest.mark.parametrize("name", sorted(path.name for path in WORKFLOWS.glob("*.yml")))
def test_every_mac_job_runs_on_the_one_image_with_our_xcode(name: str):
    # The Xcode's version is part of every Apple build's Nx key, so an image without it would build
    # and test everything again.
    for job_name, job in load_workflow(name)["jobs"].items():
        # A repository variable's name is no runner's.
        runs_on = re.sub(r"\bvars\.\w+", "", str(job.get("runs-on")))
        runners = re.findall(r"[\w.-]*(?:mac|xcode)[\w.-]*", runs_on, re.IGNORECASE)
        runners = [runner for runner in runners if "e2e" not in runner]
        assert set(runners) <= {MAC_RUNNER}, job_name


def test_every_app_is_built_by_a_job_of_its_own():
    jobs = load_workflow(PULL_REQUEST)["jobs"]
    # The apps' builds, by the device or the computer each is for: one job each, never two in one.
    builds = {name: jobs[name] for name in NATIVE_JOBS}
    for name, build in builds.items():
        named = [app for app in ("raven", "wren") if app in build["name"].lower()]
        built = set(re.findall(r"nx run(?:-many -p)? @(raven|wren)/", nx_commands(build)))
        assert built == set(named), name
        assert len(named) == 1, name
    assert len({build["name"] for build in builds.values()}) == len(builds)


def test_no_build_waits_for_another_build():
    # The one rule for every build: each starts as soon as the checks pass, on a runner of its own,
    # so the only jobs before it are the installs, the lookup and the checks, none of them a build.
    jobs = load_workflow(PULL_REQUEST)["jobs"]
    before = {"standard-checks", KEYS_JOB}
    for name in NATIVE_JOBS:
        installs = {"install-windows"} if "windows" in jobs[name]["runs-on"] else set()
        assert set(needs_of(jobs[name])) == before | installs, name
    assert needs_of(jobs[PROJECTS_JOB]) == ["install"]
    assert all(check["target"] != "build" for check in standard_checks())


# Each job of the other workflows that builds an app. `play-codes` only names version codes.
RELEASE_BUILDS = {
    "app-caches.yml": {"build-android": set()},
    "desktop-release.yml": {"build": set(), "build-wren": set(), "build-windows": set()},
    "device-release.yml": {"android": set(), "play": {"play-codes"}, "play-wren": {"play-codes"}},
    "testflight-release.yml": {"testflight": set()},
}


@pytest.mark.parametrize("name", sorted(RELEASE_BUILDS))
def test_the_other_workflows_build_every_app_at_once_too(name: str):
    jobs = load_workflow(name)["jobs"]
    for job_name, before in RELEASE_BUILDS[name].items():
        assert set(needs_of(jobs[job_name])) == before, job_name
    # Nor does a matrix hold its legs back.
    assert "max-parallel" not in (WORKFLOWS / name).read_text()


def test_a_release_s_google_play_bundles_are_built_apart_and_sent_together():
    jobs = load_workflow("device-release.yml")["jobs"]
    codes = jobs["play-codes"]["outputs"]
    for build, send, package in (
        ("play", "play-send", "tv.maester.raven"),
        ("play-wren", "play-wren-send", "tv.maester.wren"),
    ):
        bundles = jobs[build]["strategy"]["matrix"]["bundle"]
        assert {bundle["platform"] for bundle in bundles} == set(codes) == {"android-tv", "android"}
        for bundle in bundles:
            project = json.loads((ROOT / bundle["folder"] / "package.json").read_text())["name"]
            assert bundle["target"] == f"{project}:play:{bundle['platform']}"
        # One upload holds both, so the listing gets one release.
        assert jobs[send]["needs"] == build
        download, upload = jobs[send]["steps"]
        prefix = download["with"]["pattern"].removesuffix("*")
        assert all(bundle["artifact"].startswith(prefix) for bundle in bundles)
        assert upload["with"]["packageName"] == package
        assert upload["with"]["releaseFiles"] == "bundles/*.aab"
    # Play wants the phone's code above the TV's, which two builds at once cannot settle by the
    # clock, so both are named before either starts.
    named = jobs["play-codes"]["steps"][0]["run"]
    assert 'echo "android-tv=$code"' in named
    assert 'echo "android=$((code + 1))"' in named
    script = (ROOT / "apps/raven/app/scripts/play_bundle.sh").read_text()
    assert 'GITHUB_RUN_NUMBER="${PLAY_VERSION_CODE:-' in script


def test_a_job_run_again_replaces_what_its_first_attempt_uploaded():
    # An upload refuses a name the run already holds, so a re-run of a job that failed after one
    # would fail on it.
    for action in {action for actions in JOB_ACTIONS.values() for action in actions}:
        steps = load_action(action)["runs"]["steps"]
        uploads = [step for step in steps if step.get("uses") == "actions/upload-artifact@v7"]
        assert all(step["with"]["overwrite"] == "true" for step in uploads), action


# The Nx targets CI runs that never cache, each for a side effect a restore would skip or a
# result that has to name the commit it ran on.
UNCACHED_CI_TARGETS = {
    # Uploads to Google Play.
    "@raven/app:play:android",
    "@raven/app:play:android-tv",
    "@wren/app:play:android",
    "@wren/tv:play:android-tv",
    # Uploads to TestFlight.
    "@raven/app:testflight:ios",
    "@raven/app:testflight:tvos",
    "@wren/app:testflight:ios",
    "@wren/tv:testflight:tvos",
    # Checks of the packaged app itself, out of the zip the cached make left. A release's files are
    # copied beside the native source bundle no task outputs.
    "@raven/desktop:audit:bundle",
    "@raven/desktop:smoke:packaged",
    "@raven/desktop:release:assets",
    "@wren/desktop:check:seal",
    # The source receipt names the commit built, which no file input carries.
    "@raven/mpv:record:sources",
    # Electron's download, into node_modules.
    "@raven/desktop:install:electron",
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
    files = [*WORKFLOWS.glob("*.yml"), *ACTIONS.glob("*/action.yml")]
    text = "\n".join(path.read_text() for path in files)
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    run_scripts = [scripts.get(name, "") for name in re.findall(r"bun run ([\w:-]+)", text)]
    named = re.findall(r"(@[\w-]+/[\w-]+:[\w:-]+)", "\n".join([text, *run_scripts]))
    many = [
        f"{project}:{target}"
        for script in [text, *run_scripts]
        for project, targets in re.findall(r"nx run-many -p (@[\w-]+/[\w-]+) -t ([\w: ]+)", script)
        for target in targets.split()
    ]
    return {*named, *many}


def nx_packages() -> dict[str, dict]:
    """Every app's and lib's package.json, by its Nx project."""
    paths = [*ROOT.glob("apps/*/*/package.json"), *ROOT.glob("libs/*/*/package.json")]
    return {package["name"]: package for package in (json.loads(p.read_text()) for p in paths)}


def is_cached(package: dict, target: str) -> bool:
    defaults = json.loads((ROOT / "nx.json").read_text())["targetDefaults"]
    own = package["nx"].get("targets", {}).get(target, {})
    return own.get("cache", defaults.get(target, {}).get("cache", False)) is True


def test_every_nx_target_ci_runs_caches_but_the_ones_with_side_effects():
    packages = nx_packages()
    tasks = {
        (project, target)
        for project, target in (task.split(":", 1) for task in ci_nx_targets())
        if target in packages.get(project, {}).get("scripts", {})
    }
    uncached = {
        f"{project}:{target}"
        for project, target in tasks
        if not is_cached(packages[project], target)
    }
    assert uncached == UNCACHED_CI_TARGETS


def test_nothing_skips_the_nx_cache():
    # The flag ignores what Nx holds and saves nothing, so the next run is as slow. The documents
    # that forbid it name it; nothing that runs may.
    flag = r"skip-nx-cache|NX_SKIP_NX_CACHE|NX_DISABLE_NX_CACHE"
    runs = ("*.sh", "*.py", "*.ts", "*.json", "*.yml", "*.yaml", ":!scripts/tests")
    found = subprocess.run(
        ["git", "grep", "-nE", flag, "--", *runs], cwd=ROOT, capture_output=True, text=True
    )
    assert found.stdout == ""


def test_every_build_command_is_cached():
    # Every target that builds or packages something, whoever runs it, CI or a developer.
    builds_something = re.compile(r"(build|make|package|fetch:libmpv)(:|$)")
    uncached = {
        f"{name}:{target}"
        for name, package in nx_packages().items()
        for target in package.get("nx", {}).get("includedScripts", [])
        if builds_something.match(target) and not is_cached(package, target)
    }
    assert uncached == set()


def e2e_targets() -> set[tuple[str, str]]:
    """Every end to end suite of every project, whoever runs it. The steps inside one (the reverse
    tunnel, the camera's scene, the flows alone) are no suite: Nx is given only the whole."""
    inner = re.compile(r"e2e:(reverse|camera)$|e2e.*:flows$")
    return {
        (name, target)
        for name, package in nx_packages().items()
        for target in package.get("scripts", {})
        if re.match(r"e2e(:|$)", target) and not inner.search(target)
    }


def test_nx_caches_every_end_to_end_suite():
    packages = nx_packages()
    suites = e2e_targets()
    # Raven's and Wren's, turned off in CI or not.
    assert {("@raven/app", "e2e"), ("@wren/app", "e2e"), ("@raven/web", "e2e:browser")} <= suites
    for project, target in sorted(suites):
        assert target in packages[project]["nx"]["includedScripts"], (project, target)
        assert is_cached(packages[project], target), (project, target)


def release_runs(command: str) -> list[str]:
    """Every step of a desktop release that runs the command."""
    runs = [
        step["run"]
        for job in load_workflow("desktop-release.yml")["jobs"].values()
        for step in job["steps"]
        if "run" in step
    ]
    return [run for run in runs if command in run]


def test_a_release_audits_its_native_pieces_past_the_remote_cache():
    # A pull request's run writes the remote cache, so a release never restores an audit.
    assert release_runs("-t audit:native ") == [
        "bunx nx run-many -p @raven/mpv -t audit:native test:native --skipRemoteCache"
    ]


def test_a_release_makes_its_apps_past_the_remote_cache():
    # The same for the apps: a release ships only what it packaged and signed itself.
    runs = release_runs(":make")
    assert len(runs) == 3
    assert all(run.endswith(":make --skipRemoteCache") for run in runs)
