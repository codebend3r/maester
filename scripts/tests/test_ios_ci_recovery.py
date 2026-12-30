import os
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCREENSHOT_TIMEOUT = "Failed to get screenshot: Timed out while requesting screenshot."
DRIVER_LATE = "iOS driver not ready in time"


@pytest.mark.parametrize(
    ("first_exit", "second_exit", "driver_log", "printed", "expected_exit", "attempts"),
    [
        (0, 1, "", "", 0, 1),
        (1, 0, "Assertion failed", "", 1, 1),
        (1, 0, SCREENSHOT_TIMEOUT, "", 0, 2),
        (1, 1, SCREENSHOT_TIMEOUT, "", 1, 2),
        (1, 0, "", DRIVER_LATE, 0, 2),
    ],
)
def test_the_flows_run_again_only_when_maestro_itself_died(
    tmp_path: Path,
    first_exit: int,
    second_exit: int,
    driver_log: str,
    printed: str,
    expected_exit: int,
    attempts: int,
):
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    logs = tmp_path / ".maestro/tests"
    logs.mkdir(parents=True)
    (logs / "xctest_runner.log").write_text(driver_log)
    commands = {
        "bun": (
            f'echo "{printed}"\n'
            'echo run >> "$HOME/attempts"\n'
            'if [ "$(wc -l < "$HOME/attempts")" -eq 1 ]; then\n'
            f"  exit {first_exit}\nfi\nexit {second_exit}\n"
        ),
        "xcrun": 'echo "$*" >> "$HOME/reboots"\n',
    }
    for name, body in commands.items():
        command = bin_dir / name
        command.write_text("#!/bin/sh\n" + body)
        command.chmod(0o755)
    result = subprocess.run(
        ["bash", str(ROOT / "scripts/codemagic_flows.sh")],
        env={
            **os.environ,
            "HOME": str(tmp_path),
            "CI_SCRIPT": "ci:raven:ios",
            "PATH": f"{bin_dir}:/usr/bin:/bin",
        },
        capture_output=True,
        text=True,
    )
    assert result.returncode == expected_exit, result.stderr
    assert len((tmp_path / "attempts").read_text().splitlines()) == attempts
    assert (tmp_path / "reboots").exists() == (attempts == 2)
    if attempts == 2:
        # The root script boots its own simulator again.
        assert (tmp_path / "reboots").read_text().splitlines() == ["simctl shutdown all"]
