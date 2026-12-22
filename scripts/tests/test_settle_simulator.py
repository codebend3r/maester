import os
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/settle_simulator.sh"
LAUNCHD = "42"


def settle(tmp_path: Path, loads: list[int], launchd: str = LAUNCHD):
    """Runs the script against a `ps` that answers each load in turn, then the last for good."""
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    (tmp_path / "loads").write_text("".join(f"{load}\n" for load in loads))
    commands = {
        "pgrep": f"echo '{launchd}'\n",
        "sleep": "",
        "ps": (
            'echo taken >> "$HOME/samples"\n'
            'n="$(wc -l < "$HOME/samples")"\n'
            'load="$(sed -n "$((n))p" "$HOME/loads")"\n'
            '[ -n "$load" ] || load="$(tail -n 1 "$HOME/loads")"\n'
            f'echo "{LAUNCHD} $load.0 /Runtimes/iOS 26.5.simruntime/usr/libexec/mediaanalysisd"\n'
            'echo "1 900.0 /usr/bin/another-process-of-the-mac"\n'
        ),
    }
    for name, body in commands.items():
        command = bin_dir / name
        command.write_text("#!/bin/sh\n" + body)
        command.chmod(0o755)
    result = subprocess.run(
        ["bash", str(SCRIPT), "DEVICE-ID"],
        env={**os.environ, "HOME": str(tmp_path), "PATH": f"{bin_dir}:/usr/bin:/bin"},
        capture_output=True,
        text=True,
    )
    samples = tmp_path / "samples"
    return result, len(samples.read_text().splitlines()) if samples.exists() else 0


@pytest.mark.parametrize(
    ("loads", "samples"),
    [
        ([10], 4),
        ([500, 400, 10], 6),
        # A lull shorter than four samples is not settled.
        ([500, 10, 10, 10, 500, 10], 9),
    ],
)
def test_waits_until_the_simulator_stays_quiet(tmp_path: Path, loads: list[int], samples: int):
    result, taken = settle(tmp_path, loads)
    assert result.returncode == 0, result.stderr
    assert "The simulator has settled." in result.stdout
    assert "mediaanalysisd" in result.stdout
    assert taken == samples


def test_goes_on_with_a_warning_when_it_never_settles(tmp_path: Path):
    result, taken = settle(tmp_path, [500])
    assert result.returncode == 0, result.stderr
    assert "::warning::The simulator was still busy" in result.stdout
    assert taken == 60


def test_fails_without_a_booted_simulator(tmp_path: Path):
    result, taken = settle(tmp_path, [10], launchd="")
    assert result.returncode == 1
    assert "::error::No booted simulator DEVICE-ID" in result.stdout
    assert taken == 0
