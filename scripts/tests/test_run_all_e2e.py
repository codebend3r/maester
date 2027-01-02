"""How `bun e2e` closes the emulators its suites open, over an adb that takes its time."""

from pathlib import Path

import pytest
from test_mac_scripts import checkout, command, run

# An emulator stays listed for two more looks once it is told to go, as a real one does while it
# shuts down. A suite's own script starts one, as the device jobs do, and fails when told to.
ADB = """
state="$FAKE_STATE"
case "$*" in
  devices)
    echo 'List of devices attached'
    [ -f "$state/open" ] || exit 0
    if [ -f "$state/closing" ]; then
      left=$(($(cat "$state/closing") - 1))
      echo "$left" > "$state/closing"
      if [ "$left" -lt 0 ]; then
        rm "$state/open" "$state/closing"
        exit 0
      fi
    fi
    printf 'emulator-5554\\tdevice\\n'
    ;;
  *'emu avd name') printf 'raven_tv\\r\\nOK\\r\\n' ;;
  *'emu kill') echo 2 > "$state/closing" ;;
esac
"""
BUN = """
echo "$2 $([ -f "$FAKE_STATE/open" ] && echo reused || echo booted)" >> "$FAKE_STATE/suites"
touch "$FAKE_STATE/open"
rm -f "$FAKE_STATE/closing"
exit "$FAKE_RESULT"
"""


@pytest.fixture
def mac(tmp_path: Path) -> Path:
    root = checkout(tmp_path, "run_all_e2e.sh")
    (root / "bin").mkdir()
    (root / "sdk/platform-tools").mkdir(parents=True)
    (root / "state").mkdir()
    (root / "logs").mkdir()
    command(root / "sdk/platform-tools", "adb", ADB)
    command(root / "bin", "bun", BUN)
    command(root / "bin", "uname", "echo Darwin\n")
    command(root / "bin", "osascript", "echo false\n")
    command(root / "bin", "pgrep", "exit 1\n")
    command(root / "bin", "sleep", "exit 0\n")
    return root


def e2e(root: Path, *flags: str, result: int) -> list[str]:
    run(
        root,
        "run_all_e2e.sh",
        *flags,
        ANDROID_HOME=str(root / "sdk"),
        FAKE_STATE=str(root / "state"),
        FAKE_RESULT=str(result),
        TMPDIR=str(root / "logs"),
    )
    return (root / "state/suites").read_text().splitlines()


def test_each_suite_closes_its_emulator_before_the_next_one_looks(mac: Path):
    # Still shutting down, it would read as open before the next suite, which would leave its own.
    assert e2e(mac, "--only", "8,9,10", result=0) == [
        "ci:raven:android-tv booted",
        "ci:raven:android-tv:player booted",
        "ci:raven:android booted",
    ]
    assert not (mac / "state/open").exists()
    assert [path.read_text() for path in sorted(mac.glob("logs/*/*-open-before"))] == ["", "", ""]


def test_a_second_try_starts_on_an_emulator_of_its_own(mac: Path):
    assert e2e(mac, "--only", "10", result=1) == ["ci:raven:android booted"] * 2


def test_an_emulator_open_before_the_run_stays_open(mac: Path):
    (mac / "state/open").touch()
    assert e2e(mac, "--only", "10", result=1) == ["ci:raven:android reused"] * 2
    assert (mac / "state/open").exists()
