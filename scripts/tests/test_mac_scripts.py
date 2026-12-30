"""What a CI Mac runs: codemagic.yaml's scripts on a GitHub Mac, and the build a suite is given."""

import json
import os
import subprocess
import tarfile
from pathlib import Path

import pytest
from ci_workflows import ROOT, load_codemagic

SHA = "b" * 40


def command(folder: Path, name: str, body: str) -> None:
    path = folder / name
    path.write_text(f"#!/bin/bash\n{body}")
    path.chmod(0o755)


def checkout(tmp_path: Path, *scripts: str) -> Path:
    """A checkout with the scripts under test and nothing else."""
    root = tmp_path / "checkout"
    (root / "scripts").mkdir(parents=True)
    for script in scripts:
        (root / "scripts" / script).write_text((ROOT / "scripts" / script).read_text())
    return root


def run(root: Path, script: str, *arguments: str, **env: str) -> subprocess.CompletedProcess[str]:
    kept = {name: value for name, value in os.environ.items() if name in ("HOME", "TMPDIR")}
    return subprocess.run(
        ["bash", str(root / "scripts" / script), *arguments],
        env={**kept, "PATH": f"{root / 'bin'}:{os.environ['PATH']}", **env},
        capture_output=True,
        text=True,
        check=False,
    )


@pytest.fixture
def github_mac(tmp_path: Path):
    """A checkout whose `yq` answers with the workflow it is handed, as yq prints codemagic.yaml's."""

    def make(flow: dict) -> Path:
        root = checkout(tmp_path, "github_mac.sh")
        (root / "bin").mkdir()
        (root / "flow.json").write_text(json.dumps(flow))
        command(root / "bin", "yq", f'cat "{root}/flow.json"')
        return root

    return make


def test_a_github_mac_runs_each_script_in_order_with_the_workflow_s_variables(github_mac):
    variables = load_codemagic()["workflows"]["build-raven-iphone"]["environment"]["vars"]
    root = github_mac(
        {
            "environment": {"vars": variables},
            "scripts": [
                {"name": "One", "script": 'echo "LEFT=by the first=one" >> "$CM_ENV"\n'},
                {"name": "Two", "script": 'echo "$LEFT|$CI_SCRIPT|$DEVELOPER_DIR|$CCACHE_BASEDIR"'},
                {"name": "Three", "script": 'echo "$CCACHE_DIR|$CI_SHA"'},
            ],
        }
    )
    done = run(root, "github_mac.sh", "build-raven-iphone", CI_SHA=SHA)
    assert done.returncode == 0, done.stderr
    lines = [line for line in done.stdout.splitlines() if line != "::endgroup::"]
    assert lines == [
        "::group::One",
        "::group::Two",
        "by the first=one|ci:raven:ios|/Applications/Xcode_27.3.app/Contents/Developer|"
        f"{root.resolve()}",
        "::group::Three",
        f"{os.environ['HOME']}/Library/Caches/ccache|{SHA}",
    ]


def test_a_github_mac_stops_at_the_script_that_fails_and_names_it(github_mac):
    root = github_mac(
        {
            "environment": {"vars": {}},
            "scripts": [
                {"name": "Broken", "script": "exit 3"},
                {"name": "After", "script": "echo ran"},
            ],
        }
    )
    done = run(root, "github_mac.sh", "build-raven-iphone")
    assert done.returncode == 1
    assert "::error title=build-raven-iphone::Broken" in done.stdout
    assert "ran" not in done.stdout


def test_a_workflow_codemagic_yaml_does_not_have_fails(github_mac):
    root = github_mac({})
    command(root / "bin", "yq", "echo null")
    assert run(root, "github_mac.sh", "build-nothing").returncode == 2


@pytest.fixture
def suite(tmp_path: Path) -> Path:
    """A checkout, and an Apple TV's build as the pull request's run and the cache each hold it."""
    root = checkout(tmp_path, "take_build.sh", "ci_devices.py")
    (root / "tooling/ci").mkdir(parents=True)
    devices = (ROOT / "tooling/ci/devices.json").read_text()
    (root / "tooling/ci/devices.json").write_text(devices)
    (root / "apps/raven/app").mkdir(parents=True)
    held = root / "held"
    made = root / "made/ios"
    made.mkdir(parents=True)
    (made / "Podfile.lock").write_text("pods")
    app, project = held / "raven-app-tvos-simulator", held / "raven-app-tvos-simulator-test-project"
    app.mkdir(parents=True)
    project.mkdir()
    (app / "simulator-app.zip").write_text("the app")
    with tarfile.open(project / "remote-test-project.tgz", "w:gz") as tar:
        tar.add(made, arcname="ios")
    for folder in (app, project):
        with tarfile.open(held / f"copy-{folder.name}", "w") as tar:
            tar.add(folder, arcname=".")
    bin_dir = root / "bin"
    bin_dir.mkdir()
    # The last argument is the folder or the address; `gh` names the artifact with its commit.
    command(
        bin_dir,
        "gh",
        'while [ $# -gt 0 ]; do case "$1" in --name) name="$2" ;; --dir) dir="$2" ;; esac; shift; done\n'
        f'cp "{held}/${{name%-{SHA}}}"/* "$dir/"\n',
    )
    command(
        bin_dir,
        "curl",
        'for last; do :; done\nwhile [ "$1" != --output ]; do shift; done\n'
        f'cp "{held}/${{last##*/}}" "$2"\n',
    )
    command(bin_dir, "ditto", 'cp "$3" "$4/Raven.app"\n')
    return root


@pytest.mark.parametrize(
    "mac",
    [
        {"GH_TOKEN": "t", "CI_BUILD_RUN": "7", "GITHUB_REPOSITORY": "o/r"},
        {"NX_CACHE_URL": "https://cache", "NX_CACHE_TOKEN": "t", "CI_BUILD_COPY": "copy"},
    ],
    ids=["github", "codemagic"],
)
def test_a_suite_puts_the_build_back_where_the_build_left_it(suite: Path, mac: dict[str, str]):
    given = {"CI_SCRIPT": "ci:raven:tvos", "CI_BUILD_SHA": SHA, **mac}
    done = run(suite, "take_build.sh", "device", **given)
    assert done.returncode == 0, done.stderr
    app = suite / "apps/raven/app"
    products = app / "build/tvos/Build/Products/Release-appletvsimulator"
    assert (products / "Raven.app").read_text() == "the app"
    assert (app / "ios/Podfile.lock").read_text() == "pods"


def test_a_suite_given_no_build_fails(suite: Path):
    done = run(suite, "take_build.sh", "device", CI_SCRIPT="ci:raven:tvos")
    assert done.returncode == 1
    assert "No build to test" in done.stderr
