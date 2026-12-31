"""Every run that is over, kept for its page's history: one file a run, exactly as the live page last
drew it, and an index of them all. The page loads both as scripts, since it has no server."""

import json
import shutil
from pathlib import Path
from typing import Any

from folders import put
from kinds import Kind


def write(path: Path, call: str, *held: Any) -> None:
    put(path, f"{call}({', '.join(json.dumps(one, ensure_ascii=False) for one in held)})\n")


class History:
    def __init__(self, kind: Kind):
        self.kind, self.folder = kind, kind.folder / "history"
        self.index = self.folder / "index.js"

    def runs(self) -> list[dict[str, Any]]:
        text = self.index.read_text() if self.index.exists() else "receiveRuns([])"
        return json.loads(text[text.index("(") + 1 : text.rindex(")")])

    def has(self, name: str) -> bool:
        return (self.folder / f"{name}.js").exists()

    def keep(self, name: str, data: dict[str, Any], flags: list[str]) -> None:
        items = [one for shelf in data["shelves"] for one in shelf["items"]]
        for one in items:
            # A test cut short by the end of its run is not still running.
            for test in one.get("tests") or []:
                test["state"] = "ended" if test["state"] == "running" else test["state"]
        # macOS clears the runs' own folder after a few days, so what went wrong is copied.
        for one in [*items, data.get("prep") or {}]:
            if one.get("log") and Path(one["log"]).exists():
                (self.folder / name).mkdir(parents=True, exist_ok=True)
                one["log"] = shutil.copy(one["log"], self.folder / name)
        told = {"kind": self.kind.name, "done": True, "written": data["ended"], **data}
        write(self.folder / f"{name}.js", "receivePast", name, told)
        summary = {
            "id": name,
            "where": data["where"],
            "flags": flags,
            "started": data["started"],
            "ended": data["ended"],
            "halted": data.get("halted"),
            # Apps, in a run of the builds.
            "suites": [
                {
                    "title": one["title"],
                    "state": one["state"],
                    "restored": bool(one.get("restored")),
                }
                for one in items
            ],
        }
        others = [one for one in self.runs() if one["id"] != name]
        write(
            self.index, "receiveRuns", sorted([*others, summary], key=lambda one: -one["started"])
        )
