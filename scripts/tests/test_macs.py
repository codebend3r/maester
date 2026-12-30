"""Which Mac scripts/macs.py runs a part on, and what it does with each answer it gets."""

import io
import itertools
import json
import tarfile
import urllib.error
import urllib.request
import zipfile
from email.message import Message
from pathlib import Path
from typing import Any

import pytest

import codemagic_macs
import github_macs
import macs
from ci_devices import MAIN, PULL_REQUEST
from mac_parts import DESKTOP_RELEASE, TESTFLIGHT, PartFailed

PHONE = "raven-app-ios-simulator"
APPLE_TV = ["raven-app-tvos-simulator", "raven-app-tvos-simulator-test-project"]


class Codemagic:
    """A stand-in for the API: the answer to a start, then each status a build goes through."""

    def __init__(self, statuses: list[str], *, refusal: int = 0, failed: str = "", groups=()):
        self.statuses = statuses
        self.refusal = refusal
        self.failed = failed
        self.groups = [{"name": name} for name in groups]
        self.artifacts: list[dict[str, str]] = []
        self.calls: list[tuple[str, str, Any]] = []

    def __call__(self, request: urllib.request.Request, timeout: float):
        if isinstance(request, str):
            return open(request, "rb")
        path = request.full_url.removeprefix(f"{codemagic_macs.API}/").split("?")[0]
        body = json.loads(request.data) if request.data else None
        self.calls.append((request.get_method(), path, body))
        if path.endswith("/builds") and self.refusal:
            raise urllib.error.HTTPError(path, self.refusal, "", Message(), io.BytesIO(b"{}"))
        return io.BytesIO(json.dumps({"data": self.answer(path)}).encode())

    def answer(self, path: str) -> Any:
        if path.endswith("/variable-groups"):
            return self.groups
        if path.endswith("/builds"):
            return {"id": "b1"}
        if path.endswith("/actions"):
            return [{"name": self.failed}]
        status = self.statuses.pop(0) if len(self.statuses) > 1 else self.statuses[0]
        return {"id": "b1", "status": status, "artifacts": self.artifacts}

    def paths(self, method: str) -> list[str]:
        return [path for verb, path, _ in self.calls if verb == method]

    @property
    def canceled(self) -> bool:
        return "builds/b1/cancel" in self.paths("POST")


class Github:
    """A stand-in for `gh`: each run asked for goes through the statuses of its turn."""

    def __init__(self, *runs: list[str], refuses: bool = False, had_mac: bool = False):
        self.runs = [list(run) for run in runs]
        self.refuses = refuses
        self.had_mac = had_mac
        self.started: list[dict[str, Any]] = []
        self.canceled: list[str] = []
        self.downloads: list[tuple[str, str]] = []
        self.missing: set[str] = set()
        self.packed: list[str] = []

    def __call__(self, *arguments: str, body: dict[str, Any] | None = None) -> str:
        if arguments[:2] == ("run", "download"):
            return self.download(arguments)
        path = next(argument for argument in arguments if argument.startswith("repos/"))
        if path.endswith("/dispatches"):
            if self.refuses:
                raise PartFailed("HTTP 404")
            assert body is not None
            self.started.append(body)
            return json.dumps({"workflow_run_id": len(self.started)})
        run = path.split("/runs/")[1].split("/")[0]
        if path.endswith("/cancel"):
            self.canceled.append(run)
            return ""
        if path.endswith("/jobs"):
            return json.dumps({"jobs": [{"runner_name": "mac-1" if self.had_mac else ""}]})
        turns = self.runs[int(run) - 1]
        status = turns.pop(0) if len(turns) > 1 else turns[0]
        is_over = status not in {"queued", "in_progress"}
        return json.dumps(
            {"status": "completed", "conclusion": status}
            if is_over
            else {"status": status, "conclusion": None}
        )

    def download(self, arguments: tuple[str, ...]) -> str:
        name = arguments[arguments.index("--name") + 1]
        folder = Path(arguments[arguments.index("--dir") + 1])
        self.downloads.append((arguments[2], name))
        if name in self.missing:
            raise PartFailed("no valid artifacts found")
        folder.mkdir(parents=True)
        (folder / "app.zip").write_text(name)
        for artifact in self.packed:
            with tarfile.open(folder / f"{artifact}.tar", "w") as tar:
                tar.add(folder / "app.zip", arcname="app.zip")
        return ""


@pytest.fixture
def job(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    """A GitHub job's environment, with a clock only the waits move."""
    clock = [1_800_000_000.0]
    monkeypatch.setattr(macs.time, "time", lambda: clock[0])
    monkeypatch.setattr(macs.time, "sleep", lambda s: clock.__setitem__(0, clock[0] + s))
    for name, value in {
        "RUNNER_TEMP": str(tmp_path),
        "GITHUB_OUTPUT": str(tmp_path / "output"),
        "GITHUB_RUN_ID": "20",
        "GITHUB_RUN_ATTEMPT": "2",
        "GITHUB_REPOSITORY": "o/r",
        "BUILD_RUN_ID": "7",
        "BUILD_SHA": "b" * 40,
        "CODEMAGIC_API_TOKEN": "token",
        "WORKFLOW": MAIN,
        "SHA": "a" * 40,
        "BRANCH": "main",
        "PASSES": json.dumps({"e2e-iphone": {"key": "job-pass-iphone", "passed": False}}),
    }.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr(github_macs, "gh", Github(["queued"]))
    monkeypatch.setattr(codemagic_macs, "put", lambda key, file: 201)
    return tmp_path


def use_github(monkeypatch: pytest.MonkeyPatch, github: Github) -> Github:
    monkeypatch.setattr(github_macs, "gh", github)
    return github


def use(monkeypatch: pytest.MonkeyPatch, api: Codemagic) -> Codemagic:
    monkeypatch.setattr(urllib.request, "urlopen", api)
    return api


def outputs(job: Path) -> dict[str, str]:
    lines = (job / "output").read_text().splitlines()
    return dict(line.split("=", 1) for line in lines)


def failure(part: str) -> str:
    """Why the part failed the job, which every part that did not pass does."""
    with pytest.raises(SystemExit) as stopped:
        macs.run(part)
    title, why = str(stopped.value).removeprefix("::error title=").split("::", 1)
    assert title == f"{part} did not pass"
    return why


def test_a_part_that_passes_on_codemagic_is_remembered(job: Path, monkeypatch: pytest.MonkeyPatch):
    api = use(monkeypatch, Codemagic(["queued", "building", "finished"], groups=["nx-cache"]))
    macs.run("raven-iphone")
    assert outputs(job) == {"uploads": "[]", "keys": "job-pass-iphone"}
    started = next(body for verb, _, body in api.calls if verb == "POST")
    assert started == {
        "workflow_id": "e2e-raven-iphone",
        "branch": "main",
        "environment": {
            "variables": {
                "CI_SHA": "a" * 40,
                "CI_BUILD_SHA": "b" * 40,
                "CI_BUILD_COPY": "mac-build-20-2-raven-iphone",
            },
            "groups": ["nx-cache"],
        },
    }
    # Nothing is left to cancel.
    macs.stop()
    assert api.paths("POST") == [f"apps/{codemagic_macs.APP}/builds"]


def test_a_group_codemagic_does_not_have_is_never_asked_for(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    api = use(monkeypatch, Codemagic(["finished"]))
    macs.run("wren-mac")
    started = next(body for verb, _, body in api.calls if verb == "POST")
    assert started["environment"]["groups"] == []


def ready(statuses: list[str], **answers: Any) -> Codemagic:
    return Codemagic(statuses, groups=["nx-cache"], **answers)


def test_github_is_not_asked_while_codemagic_has_a_mac_free(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    use(monkeypatch, ready(["initializing", "preparing", "building", "finished"]))
    github = use_github(monkeypatch, Github(["in_progress"]))
    macs.run("raven-iphone")
    assert github.started == []


def test_a_part_codemagic_keeps_in_line_runs_on_github_s_mac(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    api = use(monkeypatch, ready(["queued"]))
    github = use_github(monkeypatch, Github(["queued", "in_progress", "success"]))
    macs.run("raven-iphone")
    assert outputs(job)["keys"] == "job-pass-iphone"
    assert github.started == [
        {
            "ref": "main",
            "inputs": {
                "workflow": "e2e-raven-iphone",
                "sha": "a" * 40,
                "build_run": "7",
                "build_sha": "b" * 40,
            },
            "return_run_details": True,
        }
    ]
    # Codemagic never starts it too.
    assert api.canceled
    assert github.canceled == []


def test_a_part_in_both_lines_runs_on_codemagic_when_its_mac_comes_first(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    api = use(monkeypatch, ready(["queued"] * 10 + ["waiting", "preparing", "finished"]))
    github = use_github(monkeypatch, Github(["queued"]))
    macs.run("raven-iphone")
    assert len(github.started) == 1
    assert github.canceled == ["1"]
    assert not api.canceled


def test_codemagic_has_priority_when_both_have_a_mac(job: Path, monkeypatch: pytest.MonkeyPatch):
    api = use(monkeypatch, ready(["queued"] * 3 + ["building", "finished"]))
    github = use_github(monkeypatch, Github(["in_progress"]))
    macs.run("raven-iphone")
    assert github.canceled == ["1"]
    assert not api.canceled


def test_a_job_github_drops_from_its_line_is_asked_for_again(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    use(monkeypatch, ready(["queued"]))
    github = use_github(monkeypatch, Github(["queued", "cancelled"], ["in_progress", "success"]))
    macs.run("raven-iphone")
    assert len(github.started) == 2


def test_a_run_that_had_a_mac_is_never_started_again(job: Path, monkeypatch: pytest.MonkeyPatch):
    # Between two looks a run can get its Mac and fail.
    use(monkeypatch, ready(["queued"]))
    github = use_github(monkeypatch, Github(["queued", "failure"], had_mac=True))
    assert failure("raven-iphone") == "failure (https://github.com/o/r/actions/runs/1)"
    assert len(github.started) == 1


@pytest.mark.parametrize("refusal", [402, 400, 401, 404, 500])
def test_a_start_codemagic_refuses_goes_to_github_at_once(
    job: Path, monkeypatch: pytest.MonkeyPatch, refusal: int
):
    api = use(monkeypatch, ready(["finished"], refusal=refusal))
    github = use_github(monkeypatch, Github(["in_progress", "success"]))
    before = macs.time.time()
    macs.run("raven-iphone")
    # Asked once: a start tried twice could make two builds.
    assert len(api.paths("POST")) == 1
    assert len(github.started) == 1
    assert macs.time.time() - before < macs.GRACE + github_macs.RUNNING_POLL + 60


def test_a_start_codemagic_was_too_busy_for_is_tried_again(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    api = use(monkeypatch, ready(["finished"], refusal=429))
    use_github(monkeypatch, Github(["success"], had_mac=True))
    macs.run("raven-iphone")
    assert len(api.paths("POST")) == codemagic_macs.TRIES


def test_a_run_with_no_token_uses_github_alone(job: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("CODEMAGIC_API_TOKEN", "")
    api = use(monkeypatch, ready(["finished"]))
    github = use_github(monkeypatch, Github(["in_progress", "success"]))
    macs.run("wren-mac")
    assert api.calls == []
    assert len(github.started) == 1


def test_a_part_neither_takes_fails_and_says_why(
    job: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
):
    use(monkeypatch, ready(["finished"], refusal=402))
    use_github(monkeypatch, Github(refuses=True))
    why = failure("raven-iphone")
    assert "Codemagic has no build minutes left" in why
    assert "HTTP 404" in why
    # Nothing is remembered.
    assert not (job / "output").exists()


def test_a_part_github_refuses_still_waits_for_codemagic(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    use(monkeypatch, ready(["queued"] * 30 + ["building", "finished"]))
    use_github(monkeypatch, Github(refuses=True))
    macs.run("raven-iphone")
    assert outputs(job)["keys"] == "job-pass-iphone"


@pytest.mark.parametrize(
    ("status", "failed", "why"),
    [
        ("failed", "🎬 Flows", "🎬 Flows"),
        ("canceled", "", "canceled"),
        ("timeout", "", "timeout"),
        ("skipped", "", "skipped"),
    ],
)
def test_a_build_that_does_not_finish_fails_the_job_and_says_where(
    job: Path, monkeypatch: pytest.MonkeyPatch, status: str, failed: str, why: str
):
    api = use(monkeypatch, ready(["building", status], failed=failed))
    github = use_github(monkeypatch, Github(["in_progress"]))
    assert failure("raven-iphone").startswith(f"{why} (https://codemagic.io/app/")
    # It ended by itself, so there is nothing to cancel, and a failed part never runs again.
    assert len(api.paths("POST")) == 1
    assert github.started == []


def test_a_part_waits_in_both_lines_until_the_job_is_out_of_time(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    api = use(monkeypatch, ready(["queued"]))
    github = use_github(monkeypatch, Github(["queued"]))
    before = macs.time.time()
    assert failure("raven-iphone") == macs.OUT_OF_TIME
    waited = macs.time.time() - before
    assert macs.JOB_LIMIT <= waited <= macs.JOB_LIMIT + macs.POLL
    assert api.canceled
    assert github.canceled == ["1"]


def test_github_is_not_asked_more_often_than_its_limit_allows(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    use(monkeypatch, ready(["queued"]))
    github = use_github(monkeypatch, Github(["queued"]))
    asked: list[float] = []
    state = github_macs.state
    monkeypatch.setattr(
        github_macs, "state", lambda run: asked.append(macs.time.time()) or state(run)
    )
    failure("raven-iphone")
    assert min(later - sooner for sooner, later in itertools.pairwise(asked)) >= 60
    assert github.started


@pytest.mark.parametrize(
    ("part", "artifacts"),
    [
        ("raven-ipad-player", [PHONE]),
        ("raven-apple-tv", APPLE_TV),
        ("raven-mac", ["raven-native-handoff"]),
        ("wren-mac", []),
    ],
)
def test_a_suite_runs_on_the_pull_request_s_build(
    job: Path, monkeypatch: pytest.MonkeyPatch, part: str, artifacts: list[str]
):
    lent: list[str] = []
    monkeypatch.setattr(codemagic_macs, "put", lambda key, file: lent.append(key) or 201)
    use(monkeypatch, ready(["building", "finished"]))
    github = use_github(monkeypatch, Github())
    macs.run(part)
    assert github.downloads == [("7", f"{artifact}-{'b' * 40}") for artifact in artifacts]
    # A copy of its own, so no other suite writes the same entry at the same time.
    assert lent == [f"mac-build-20-2-{part}-{artifact}" for artifact in artifacts]


def test_a_suite_with_no_build_fails_and_starts_no_mac(job: Path, monkeypatch: pytest.MonkeyPatch):
    api = use(monkeypatch, ready(["finished"]))
    github = use_github(monkeypatch, Github())
    github.missing = {f"{PHONE}-{'b' * 40}"}
    assert f"left no {PHONE} to test, and a suite never builds one" in failure("raven-iphone")
    assert api.calls == []
    assert github.started == []


def test_a_suite_codemagic_cannot_read_the_build_of_runs_on_github(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(codemagic_macs, "put", lambda key, file: 0)
    api = use(monkeypatch, ready(["finished"]))
    github = use_github(monkeypatch, Github(["in_progress", "success"]))
    macs.run("raven-iphone")
    assert api.calls == []
    assert len(github.started) == 1


def test_a_build_made_on_github_s_mac_comes_back(job: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("WORKFLOW", PULL_REQUEST)
    use(monkeypatch, ready(["queued"]))
    github = use_github(monkeypatch, Github(["in_progress", "success"]))
    github.packed = APPLE_TV
    macs.run("raven-apple-tv")
    assert github.started[0]["inputs"] == {"workflow": "build-raven-apple-tv", "sha": "a" * 40}
    assert json.loads(outputs(job)["uploads"]) == APPLE_TV
    for artifact in APPLE_TV:
        assert (job / "handoff" / artifact / "app.zip").exists()


def test_a_release_waits_for_codemagic_alone(job: Path, monkeypatch: pytest.MonkeyPatch):
    # Only Codemagic holds its keys.
    monkeypatch.setenv("WORKFLOW", DESKTOP_RELEASE)
    groups = ["nx-cache", *codemagic_macs.KEY_GROUPS.values()]
    use(monkeypatch, Codemagic(["queued"], groups=groups))
    github = use_github(monkeypatch, Github(["in_progress"]))
    assert failure("raven-mac-release") == macs.OUT_OF_TIME
    assert github.started == []


def test_a_release_is_built_at_its_tag_with_its_own_keys(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("WORKFLOW", DESKTOP_RELEASE)
    monkeypatch.setenv("TAG", "v1.2.3")
    monkeypatch.setenv("PASSES", "{}")
    groups = ["nx-cache", *codemagic_macs.KEY_GROUPS.values()]
    api = use(monkeypatch, Codemagic(["finished"], groups=groups))
    api.artifacts = bundle(job, ["wren-release-darwin-arm64"])
    macs.run("wren-mac-release")
    started = next(body for verb, _, body in api.calls if verb == "POST")
    assert started == {
        "workflow_id": "wren-mac-release",
        "tag": "v1.2.3",
        "environment": {
            "variables": {"CI_SHA": "a" * 40},
            "groups": ["nx-cache", "mac-signing"],
        },
    }
    assert outputs(job) == {"uploads": '["wren-release-darwin-arm64"]', "keys": ""}


@pytest.mark.parametrize("workflow", [PULL_REQUEST, MAIN])
def test_no_build_but_a_release_asks_for_a_key(
    job: Path, monkeypatch: pytest.MonkeyPatch, workflow: str
):
    monkeypatch.setenv("WORKFLOW", workflow)
    use(monkeypatch, Codemagic([], groups=["nx-cache", *codemagic_macs.KEY_GROUPS.values()]))
    assert codemagic_macs.groups_for("raven-mac") == ["nx-cache"]


def test_a_release_without_its_keys_never_starts(job: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("WORKFLOW", TESTFLIGHT)
    api = use(monkeypatch, Codemagic(["finished"], groups=["nx-cache"]))
    assert "no app-store-connect variable group" in failure("raven-iphone-testflight")
    assert api.paths("POST") == []


def test_a_canceled_job_stops_what_it_waited_for_on_both(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    api = use(monkeypatch, ready(["building"]))
    github = use_github(monkeypatch, Github(["queued"]))
    macs.remember([codemagic_macs.CodemagicMac("b1"), github_macs.GithubMac("5")])
    macs.stop()
    macs.stop()
    assert api.paths("POST") == ["builds/b1/cancel"]
    assert github.canceled == ["5"]


def bundle(folder: Path, artifacts: list[str]) -> list[dict[str, str]]:
    """What Codemagic lists for a build that packed these: the app it knows, and its bundle."""
    kept = folder / "maester_1_artifacts.zip"
    with zipfile.ZipFile(kept, "w") as file:
        file.writestr("apps/wren/out/Wren.dmg", "app")
        for artifact in artifacts:
            (folder / f"{artifact}.txt").write_text(artifact)
            with tarfile.open(folder / f"{artifact}.tar", "w") as tar:
                tar.add(folder / f"{artifact}.txt", arcname="app.zip")
            file.write(folder / f"{artifact}.tar", f"{artifact}.tar")
    return [
        {"name": "Wren.dmg", "type": "glob_matched", "short_lived_download_url": "unread"},
        {"name": kept.name, "type": "bundle", "short_lived_download_url": str(kept)},
    ]


def test_a_build_s_artifacts_come_back_each_to_a_folder_of_its_own(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("WORKFLOW", PULL_REQUEST)
    api = use(monkeypatch, Codemagic(["finished"]))
    api.artifacts = bundle(job, APPLE_TV)
    macs.run("raven-apple-tv")
    assert json.loads(outputs(job)["uploads"]) == APPLE_TV
    for artifact in APPLE_TV:
        assert (job / "handoff" / artifact / "app.zip").read_text() == artifact


@pytest.mark.parametrize("packed", [APPLE_TV[:1], None])
def test_a_build_whose_artifacts_do_not_all_come_back_fails_the_job(
    job: Path, monkeypatch: pytest.MonkeyPatch, packed: list[str] | None
):
    monkeypatch.setenv("WORKFLOW", PULL_REQUEST)
    api = use(monkeypatch, Codemagic(["finished"]))
    api.artifacts = bundle(job, packed) if packed else []
    assert failure("raven-apple-tv").startswith("the artifacts did not come back")
    assert not (job / "output").exists()


def found(run: str, *keys: str) -> str:
    return json.dumps(
        {key: {"key": f"pass-{key}", "passed": True, "run": run, "sha": "b"} for key in keys}
    )


def test_work_an_earlier_run_did_is_uploaded_again_with_no_build(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("WORKFLOW", PULL_REQUEST)
    monkeypatch.setenv("PASSES", found("7", "build-apple-tv"))
    github = use_github(monkeypatch, Github())
    api = use(monkeypatch, Codemagic(["finished"]))
    macs.run("raven-apple-tv")
    assert api.calls == []
    assert github.downloads == [("7", f"{artifact}-b") for artifact in APPLE_TV]
    # Already remembered.
    assert outputs(job) == {"uploads": json.dumps(APPLE_TV), "keys": ""}


def test_only_what_no_earlier_run_did_is_taken_from_a_new_build(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    # The engine passed before; the app beside it did not.
    monkeypatch.setenv("WORKFLOW", PULL_REQUEST)
    passes = json.loads(found("7", "desktop-native", "desktop-test"))
    passes["desktop-app"] = {"key": "pass-desktop-app", "passed": False}
    monkeypatch.setenv("PASSES", json.dumps(passes))
    api = use(monkeypatch, Codemagic(["finished"]))
    api.artifacts = bundle(job, ["raven-player-darwin-arm64"])
    macs.run("raven-mac")
    assert len(json.loads(outputs(job)["uploads"])) == 4
    assert outputs(job)["keys"] == "pass-desktop-app"


def test_a_run_started_again_never_reads_its_own_lost_artifacts(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("WORKFLOW", PULL_REQUEST)
    monkeypatch.setenv("PASSES", found("20", "build-iphone"))
    api = use(monkeypatch, Codemagic(["finished"], refusal=402))
    use_github(monkeypatch, Github(refuses=True))
    failure("raven-iphone")
    assert len(api.paths("POST")) == 1
