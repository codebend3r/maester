"""What a CI Mac runs around an app's own steps: the build a suite is given, and a release's keys."""

import os
import subprocess
import tarfile
from pathlib import Path

import pytest
from ci_workflows import ROOT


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
def suite(tmp_path: Path) -> Path:
    """A checkout, and an Apple TV's build as the pull request's run holds it, in `held`."""
    root = checkout(tmp_path, "unpack_apple_build.sh", "ci_devices.py")
    (root / "tooling/ci").mkdir(parents=True)
    devices = (ROOT / "tooling/ci/devices.json").read_text()
    (root / "tooling/ci/devices.json").write_text(devices)
    (root / "apps/raven/app").mkdir(parents=True)
    made = root / "made/ios"
    made.mkdir(parents=True)
    (made / "Podfile.lock").write_text("pods")
    held = root / "held"
    held.mkdir()
    (held / "simulator-app.zip").write_text("the app")
    with tarfile.open(held / "remote-test-project.tgz", "w:gz") as tar:
        tar.add(made, arcname="ios")
    (root / "bin").mkdir()
    command(root / "bin", "ditto", 'cp "$3" "$4/Raven.app"\n')
    return root


def test_a_suite_puts_the_build_back_where_the_build_left_it(suite: Path):
    done = run(suite, "unpack_apple_build.sh", str(suite / "held"), CI_SCRIPT="ci:raven:tvos")
    assert done.returncode == 0, done.stderr
    app = suite / "apps/raven/app"
    products = app / "build/tvos/Build/Products/Release-appletvsimulator"
    assert (products / "Raven.app").read_text() == "the app"
    assert (app / "ios/Podfile.lock").read_text() == "pods"


def test_a_suite_whose_test_project_is_missing_fails(suite: Path):
    (suite / "held/remote-test-project.tgz").unlink()
    done = run(suite, "unpack_apple_build.sh", str(suite / "held"), CI_SCRIPT="ci:raven:tvos")
    assert done.returncode != 0


KEYS = {
    "RAVEN_DEVELOPER_ID_P12": "p12",
    "RAVEN_DEVELOPER_ID_P12_PASSWORD": "password",
    "RAVEN_NOTARY_KEY": "key",
    "RAVEN_NOTARY_KEY_ID": "id",
    "RAVEN_NOTARY_ISSUER_ID": "issuer",
}


@pytest.mark.parametrize("missing", sorted(KEYS))
def test_a_release_without_every_key_fails_before_it_signs(tmp_path: Path, missing: str):
    # Signed ad hoc, it would go out and Gatekeeper would refuse it. A secret GitHub does not have
    # comes through empty.
    root = checkout(tmp_path, "mac_signing.sh")
    env = {**KEYS, missing: "", "GITHUB_ENV": str(tmp_path / "env"), "HOME": str(tmp_path)}
    done = run(root, "mac_signing.sh", **env)
    assert done.returncode != 0
    assert missing in done.stderr
    assert not (tmp_path / "env").exists()
