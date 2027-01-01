"""What each end to end suite has tested so far, read from what its runner leaves on disk.

Nx holds a suite's output back until it ends, so while one runs its tests are read from the runner's
own files. A finished suite's log then gives the exact results. A test's state is waiting, running,
passed, failed, skipped, or ended (over, its result not known yet).
"""

import re
import time
from pathlib import Path
from typing import Any

from logs import text_of
from maestro_tests import MaestroTests
from playwright_tests import PlaywrightTests

PLAYWRIGHT = {
    "splash:e2e": "apps/raven/splash",
    "web:e2e": "apps/raven/web",
    "wren:web:e2e": "apps/wren/wren-web",
    "ci:desktop:e2e": "apps/raven/desktop",
    "wren:desktop:e2e": "apps/wren/wren-desktop",
}
XCTEST = {
    "ci:raven:tvos": "apps/raven/app/tvos-e2e",
    "ci:wren:tv:tvos": "apps/wren/wren-tv/tvos-e2e",
}
# Where each app's flows are, by how its scripts start, the longest first.
MAESTRO = {"ci:wren:tv": "wren/wren-tv", "ci:wren:": "wren/wren-app", "ci:raven:": "raven/app"}
CASE = re.compile(r"Test Case '-\[\S+?\.?(\w+) (test\w+)\]' (passed|failed) \(([\d.]+) seconds\)")
SWIFT_TEST = re.compile(r"^\s+func (test\w+)", re.M)
TRY = re.compile(r"^=== \d+\. .+, try (\d+) ===$", re.M)


def words(name: str) -> str:
    """testPlaysFromHome becomes Plays from home."""
    split = re.sub(
        r"(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])", " ", name.removeprefix("test")
    )
    return split[:1].upper() + split[1:].lower().replace(" tv", " TV").replace(" menu ", " Menu ")


def last_try(log: Path) -> tuple[str, int]:
    """The output of the suite's newest try, and which try that is."""
    parts = TRY.split(text_of(log))
    return (parts[-1], int(parts[-2])) if len(parts) > 1 else (parts[0], 1)


class XCTests:
    """The plan comes from the Swift files, the results from the log once xcodebuild ends."""

    def __init__(self, folder: Path):
        self.folder = folder

    def begin(self, since: float) -> None:
        """Holds nothing of a try."""

    def tests(self, text: str, *, is_live: bool) -> list[dict[str, Any]]:
        final = {
            (suite, name): {"state": state, "seconds": float(took)}
            for suite, name, state, took in CASE.findall(text)
        }
        # DevicePlaybackTests are a real Apple TV's, never the simulator's.
        files = [
            file
            for file in sorted(self.folder.glob("*Tests.swift"))
            if file.stem != "DevicePlaybackTests"
        ]
        return [
            {
                "name": words(name),
                "group": words(file.stem.removesuffix("Tests")),
                "state": "waiting",
                **final.get((file.stem, name), {}),
            }
            for file in files
            for name in SWIFT_TEST.findall(file.read_text())
        ]


def reader_of(
    script: str, log: Path, root: Path
) -> PlaywrightTests | XCTests | MaestroTests | None:
    """What reads a suite's tests: every device's `ci:*` script that is no other kind is Maestro's."""
    if script in PLAYWRIGHT:
        return PlaywrightTests(root / PLAYWRIGHT[script], log)
    if script in XCTEST:
        return XCTests(root / XCTEST[script])
    app = next((app for start, app in MAESTRO.items() if script.startswith(start)), None)
    flows = root / "apps" / app / "e2e" if app else None
    return MaestroTests(flows, log, is_android="android" in script) if flows else None


class SuiteTests:
    """One suite's tests, read again as it goes on."""

    def __init__(self, script: str, log: Path, root: Path):
        self.log, self.tries = log, 1
        self.reader = reader_of(script, log, root)

    def tests(self, is_live: bool) -> list[dict[str, Any]]:
        if not self.reader:
            return []
        text, tries = last_try(self.log)
        if tries != self.tries:
            self.tries = tries
            self.reader.begin(time.time() - 5)
        return self.reader.tests(text, is_live=is_live)
