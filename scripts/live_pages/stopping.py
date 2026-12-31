"""Ends a run as its own script would have: what a suite opened is closed, and nothing else."""

import os
import re
import signal
import time
from collections.abc import Callable
from pathlib import Path
from typing import NamedTuple

from kinds import Kind
from logs import born
from processes import processes, said_by, signal_all, tree
from runs import STOPPED, Run, folder_since, results, suite_logs

ADB = str(
    Path(os.environ.get("ANDROID_HOME", Path.home() / "Library/Android/sdk")) / "platform-tools/adb"
)
# simctl is Xcode's, and this Mac's chosen tools may be the command line ones, which have none.
XCODE = {"DEVELOPER_DIR": "/Applications/Xcode.app/Contents/Developer", **os.environ}
SIMULATOR = re.compile(r"launchd_sim .*/Devices/([0-9A-F-]{36})")
BOOTED = re.compile(r"\(([0-9A-F-]{36})\) \(Booted\)")


def emulators() -> set[str]:
    rows = said_by(ADB, "devices").splitlines()
    return {row.split()[0] for row in rows if row.startswith("emulator-")}


def emulators_before(log: Path) -> set[str]:
    """Those the runner noted as open when it started the suite."""
    note = log.with_name(f"{log.name[:2]}-open-before")
    return set(note.read_text().split()) if note.exists() else set()


def simulators() -> set[str]:
    return set(BOOTED.findall(said_by("xcrun", "simctl", "list", "devices", "booted", env=XCODE)))


def simulators_before(log: Path) -> set[str]:
    """Those already open when the suite started, by when each one's own process did. The runner's
    note leaves simulators out when the command line tools are this Mac's chosen ones."""
    found = ((SIMULATOR.search(row.args), row) for row in processes())
    return {match[1] for match, row in found if match and row.started < born(log)}


class Devices(NamedTuple):
    """A kind of device: which suites use it, which are open, and how one is closed."""

    suites: re.Pattern[str]
    opened: Callable[[], set[str]]
    before: Callable[[Path], set[str]]
    close: Callable[[str], str]


DEVICES = (
    Devices(
        re.compile("android"),
        emulators,
        emulators_before,
        lambda device: said_by(ADB, "-s", device, "emu", "kill"),
    ),
    Devices(
        re.compile(r"-(ios|ipad|tvos)"),
        simulators,
        simulators_before,
        lambda device: said_by("xcrun", "simctl", "shutdown", device, env=XCODE),
    ),
)


def wait_until(is_done: Callable[[], bool], *, limit: int) -> None:
    until = time.time() + limit
    while time.time() < until and not is_done():
        time.sleep(0.5)


def stop(pid: int) -> None:
    """Ends a process and all it started. Nx must end by itself: killed, it leaves locks behind."""
    held = set(tree(pid)) - {os.getpid()}

    def left():
        return [row for row in processes() if row.pid in held and not row.is_gone]

    signal_all(held, signal.SIGTERM)
    wait_until(lambda: not left(), limit=30)
    signal_all([row.pid for row in left() if "/nx" not in row.args], signal.SIGKILL)


def end_run(kind: Kind, run: Run, pid: int, why: str) -> None:
    """Call it alone(), so no other run starts among the devices of this one. `pid` is the process
    that started the run, and `why` is the word the page shows for how it ended."""
    folder = folder_since(kind, run.started, run.pid)
    over = {result.log.name for result in results(folder).values()} if folder else set()
    unfinished = [log for log in suite_logs(folder) if log.name not in over] if folder else []
    used = [
        (devices, devices.before(log))
        for log in unfinished
        for devices in DEVICES
        if devices.suites.search(log.name)
    ]
    if folder:
        (folder / STOPPED).write_text(why)
    stop(pid)
    for devices, before in used:
        for device in devices.opened() - before:
            devices.close(device)
    if used:
        # The suites' own scripts end the fixture server this way too.
        said_by("pkill", "-f", "src/e2e/fixtureServer.ts")
    wait_until(lambda: all(devices.opened() <= before for devices, before in used), limit=20)
