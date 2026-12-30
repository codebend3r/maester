"""A device's local job replays flows that already passed, and boots nothing for them."""

import os
import subprocess
from pathlib import Path

import pytest
from ci_workflows import ROOT

DRIVERS = ("ios", "tvos", "android")


def job(tmp_path: Path, driver: str, *, has_pass: bool) -> list[str]:
    """What a driver's whole job runs, with every command it would run only named."""
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    for name in ("bun", "bunx"):
        (bin_dir / name).write_text(
            f'#!/bin/sh\necho "{name} $*" >> "{tmp_path}/ran"\n'
            f'case "$*" in *hasPass.ts*) exit {0 if has_pass else 1} ;; esac\n'
        )
        (bin_dir / name).chmod(0o755)
    script = (
        f'source "{ROOT}/scripts/local_ci_{driver}.sh"\n'
        "has_pass() { bun tooling/ci/hasPass.ts; }\n"
        "find_device() { SIM_DEVICE=the-simulator; }\n"
        "start_fixture() { :; }\n"
        "run_steps\n"
    )
    env = {
        "HOME": str(tmp_path),
        "TMPDIR": str(tmp_path),
        "PATH": f"{bin_dir}:{os.environ['PATH']}",
        "JOB": "the-job",
        "DEVICE": "device",
        "E2E_TARGET": "@raven/app:e2e",
        "BUILD_TARGET": "@raven/app:build",
        "SIMULATOR": "simulator",
        "AVD": "avd",
        "APP_DIR": "apps/raven/app",
    }
    done = subprocess.run(
        ["bash", "-euo", "pipefail", "-c", script], env=env, capture_output=True, text=True
    )
    assert done.returncode == 0, done.stderr
    return (tmp_path / "ran").read_text().splitlines()


@pytest.mark.parametrize("driver", DRIVERS)
def test_flows_that_already_passed_only_replay(tmp_path: Path, driver: str):
    asked, replayed = job(tmp_path, driver, has_pass=True)
    assert "hasPass.ts" in asked
    assert replayed.startswith("bunx nx run @raven/app:e2e")


@pytest.mark.parametrize("driver", DRIVERS)
def test_flows_with_no_pass_run_the_whole_job(tmp_path: Path, driver: str):
    _, *steps = job(tmp_path, driver, has_pass=False)
    ran = [step.removeprefix("bun run the-job ") for step in steps]
    assert ran[0] == "tools"
    assert {"build", "install"} <= set(ran)
    assert ran[-1] == "e2e"
