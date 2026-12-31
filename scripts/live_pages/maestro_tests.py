"""The single tests of a Maestro suite: a folder a run, holding a log written as it goes and a record
of each finished flow."""

import contextlib
import json
import re
import time
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from logs import born

MAESTRO_RUNS = Path.home() / ".maestro" / "tests"
FLOW = re.compile(r"\[(Passed|Failed)\] (.+?) \((?:(\d+)m )?(\d+)s\)")
NAME = re.compile(r"^name:\s*(.+)$", re.M)
PLAN = re.compile(r"flowsToRun=\[([^\]]*)\]")
STARTED = re.compile(r"(\d\d):(\d\d):(\d\d)\.\d+ .*?runFlow:\s+Running flow (.+)$")
DOING = re.compile(r"onCommandStart: (.+) RUNNING$")
# Steps of Maestro's own, which say nothing of what the flow does.
SILENT = ("Run flow when", "Define variables", "Apply configuration")


def flow_name(path: Path) -> str:
    match = None
    with contextlib.suppress(OSError):
        match = NAME.search(path.read_text())
    return match[1].strip().strip("\"'") if match else path.stem


def flow_result(folder: Path) -> dict[str, Any] | None:
    """How a flow ended, from the steps Maestro records once it has."""
    try:
        steps = [step["metadata"] for step in json.loads((folder / "commands.json").read_text())]
    except (OSError, ValueError, KeyError):
        return None
    if not steps:
        return None
    # An optional step that did not match fails too, deeper down; only one of the flow itself fails it.
    wrong = next(
        (step for step in steps if step.get("depth") == 0 and step["status"] == "FAILED"), None
    )
    ended = max(step["timestamp"] + (step.get("duration") or 0) for step in steps)
    seconds = (ended - steps[0]["timestamp"]) / 1000
    if not wrong:
        return {"state": "passed", "seconds": seconds}
    note = (wrong.get("error") or {}).get("message", "")[:200]
    return {"state": "failed", "seconds": seconds, "note": note}


class FlowRun:
    """One folder Maestro made, read as its log grows."""

    def __init__(self, folder: Path):
        self.folder = folder
        self.day = datetime.strptime(folder.name[:17], "%Y-%m-%d_%H%M%S")
        self.at = 0
        # The flows it is to run, once its log lists them, and when each one it began did.
        self.plan: list[Path] = []
        self.started: list[tuple[str, float]] = []
        self.doing = ""
        self.is_emulator: bool | None = None

    def read(self) -> None:
        """Takes in what the log gained since the last look, up to its last whole line."""
        try:
            with (self.folder / "maestro.log").open("rb") as file:
                file.seek(self.at)
                held = file.read()
        except OSError:
            return
        held = held[: held.rfind(b"\n") + 1]
        self.at += len(held)
        for row in held.decode(errors="replace").splitlines():
            self.take(row)

    def take(self, row: str) -> None:
        if not self.plan and (plan := PLAN.search(row)):
            files = (file.strip() for file in plan[1].split(","))
            self.plan = [Path(file) for file in files if file.endswith(".yaml")]
        if "Selected device" in row:
            self.is_emulator = "emulator-" in row
        if flow := STARTED.match(row):
            hour, minute, second, name = flow.groups()
            at = self.day.replace(hour=int(hour), minute=int(minute), second=int(second))
            # The log gives no day, and a run can go on past midnight.
            at += timedelta(days=at < self.day - timedelta(minutes=5))
            self.started.append((name.strip(), at.timestamp()))
            self.doing = ""
        doing = DOING.search(row)
        if doing and not doing[1].startswith(SILENT):
            self.doing = doing[1][:140]

    def is_of(self, flows: Path, *, is_android: bool) -> bool:
        """Whether it runs these flows on this kind of device, not another app's or checkout's."""
        is_device = self.is_emulator is None or self.is_emulator == is_android
        return is_device and any(file.is_relative_to(flows) for file in self.plan)

    def tests(self, final: dict[str, dict[str, Any]], *, is_live: bool) -> list[dict[str, Any]]:
        last = len(self.started) - 1

        def state(n: int, name: str) -> dict[str, Any]:
            # The suite's log has the last word; only Maestro's record says why a flow failed.
            if known := {**(flow_result(self.folder / name) or {}), **final.get(name, {})}:
                return known
            # Its steps are not written yet, or never were.
            is_running = is_live and n == last
            return {"state": "running", "doing": self.doing} if is_running else {"state": "ended"}

        begun = {name for name, _ in self.started}
        names = [flow_name(file) for file in self.plan]
        return [
            *(
                {"name": name, "group": "", "started": start, **state(n, name)}
                for n, (name, start) in enumerate(self.started)
            ),
            *(
                {"name": name, "group": "", "state": "waiting"}
                for name in names
                if name not in begun
            ),
        ]


class MaestroTests:
    def __init__(self, flows: Path, log: Path, *, is_android: bool):
        self.flows, self.log, self.is_android = flows, log, is_android
        self.begin(born(log))

    def begin(self, since: float) -> None:
        """Forgets what the last try did."""
        self.since = since
        self.runs: dict[Path, FlowRun] = {}

    def tests(self, text: str, *, is_live: bool) -> list[dict[str, Any]]:
        until = time.time() + 1 if is_live else self.log.stat().st_mtime
        for folder in sorted(MAESTRO_RUNS.glob("20*")):
            if self.since <= born(folder) <= until:
                self.runs.setdefault(folder, FlowRun(folder))
        final = {
            name: {"state": state.lower(), "seconds": int(minutes or 0) * 60 + int(seconds)}
            for state, name, minutes, seconds in FLOW.findall(text)
        }
        found = []
        for run in self.runs.values():
            run.read()
            if run.is_of(self.flows, is_android=self.is_android):
                found += run.tests(final, is_live=is_live)
        return found
