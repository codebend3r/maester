"""A run of the builds, as its page draws it: every app, from what run.sh leaves of each build."""

from pathlib import Path
from typing import Any, NamedTuple

from following import Follower, RunView, Shelved
from kinds import BUILDS
from logs import born, failure, reused, step_of
from runs import RESULTS, Result, results


class App(NamedTuple):
    name: str
    title: str
    device: str
    product: str
    shelf: str


APPS = [
    App("raven:web", "Raven web and maester.tv", "browser", "raven", "Raven"),
    App("ci:raven:mac", "Raven for Mac", "laptop", "raven", "Raven"),
    App("ci:raven:fire-tv", "Raven for Fire TV", "stick", "raven", "Raven"),
    App("ci:raven:ios", "Raven for iPhone and iPad", "pair", "raven", "Raven"),
    App("ci:raven:tvos", "Raven for Apple TV", "tv", "raven", "Raven"),
    App("ci:raven:android-tv", "Raven for Android TV", "tv", "raven", "Raven"),
    App("ci:raven:android", "Raven for Android phones", "phone", "raven", "Raven"),
    App("wren:web", "Wren web and Sparrow web", "browser", "wren", "Wren"),
    App("ci:wren:mac", "Wren for Mac", "laptop", "wren", "Wren"),
    App("ci:wren:ios", "Wren for iPhone and iPad", "pair", "wren", "Wren"),
    App("ci:wren:android", "Wren for Android phones", "phone", "wren", "Wren"),
    App("ci:wren:tv:tvos", "Wren for Apple TV", "tv", "wren", "Wren"),
    App("ci:wren:tv:android-tv", "Wren for Android TV", "tv", "wren", "Wren"),
]
PREPARATIONS = {
    "install": "Installing dependencies",
    "libraries": "Building the shared libraries",
    "engine": "Building the video engine",
}

# What Nx did with a build that is not over.
NO_CACHE = {"result": None, "build": None}


def log_of(folder: Path, app: App) -> Path:
    return folder / f"{app.name.replace(':', '-')}.log"


def ended(result: Result) -> dict[str, Any]:
    """A build that is over, as run.sh says it went."""
    return {
        "state": result.state,
        "restored": result.cache == "hit",
        "nx": {"result": None if result.cache == "-" else result.cache, "build": None},
        "reused": reused(result.log),
        "seconds": result.took,
        **({} if result.state == "passed" else failure(result.log)),
    }


class BuildsView(RunView):
    def card(self, app: App) -> Shelved:
        name, title, device, product, shelf = app
        return shelf, {"id": name, "title": title, "device": device, "product": product}

    def item(self, app: App, *, is_live: bool, halted: str | None) -> dict[str, Any]:
        result = results(self.folder).get(app.name) if self.folder else None
        if result:
            return ended(result)
        log = log_of(self.folder, app) if self.folder else None
        if not log or not log.exists():
            return {"state": "waiting", "nx": NO_CACHE}
        state = "running" if is_live else halted or "stopped"
        return {"state": state, "nx": NO_CACHE, "started": born(log), "step": step_of(log)}

    def more(self, *, is_live: bool, halted: str | None) -> dict[str, Any]:
        """The newest of the steps that come before the first build. The run ends on one that fails."""
        if not self.folder or any(log_of(self.folder, app).exists() for app in APPS):
            return {"prep": None}
        begun = [(self.folder / f"{step}.log", title) for step, title in PREPARATIONS.items()]
        found = [(log, title) for log, title in begun if log.exists()]
        if not found:
            return {"prep": None}
        log, title = found[-1]
        wrong = {} if is_live or halted else {"failed": True, **failure(log)}
        return {"prep": {"title": title, "started": born(log), "step": step_of(log), **wrong}}


class BuildRuns(Follower):
    kind = BUILDS

    def view_of(self, root: Path, flags: list[str]) -> RunView:
        return BuildsView(None, [app for app in APPS if not flags or app.name in flags])

    def old_view(self, folder: Path) -> RunView | None:
        # An older run.sh left no results, so how each build went is not known.
        if not (folder / RESULTS).exists():
            return None
        taken = [app for app in APPS if log_of(folder, app).exists()]
        return BuildsView(folder, taken) if taken else None
