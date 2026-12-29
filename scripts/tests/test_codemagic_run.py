"""What scripts/codemagic.py does with each answer Codemagic gives."""

import io
import json
import tarfile
import urllib.error
import urllib.request
import zipfile
from email.message import Message
from pathlib import Path
from typing import Any

import pytest

import codemagic
from ci_devices import MAIN, PULL_REQUEST

APPLE_TV = ["raven-app-tvos-simulator", "raven-app-tvos-simulator-test-project"]
STATUS_PAUSE = codemagic.POLL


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
        path = request.full_url.removeprefix(f"{codemagic.API}/").split("?")[0]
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


@pytest.fixture
def job(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    """A GitHub job's environment, with a clock only the waits move."""
    clock = [1_800_000_000.0]
    monkeypatch.setattr(codemagic.time, "time", lambda: clock[0])
    monkeypatch.setattr(codemagic.time, "sleep", lambda s: clock.__setitem__(0, clock[0] + s))
    for name, value in {
        "RUNNER_TEMP": str(tmp_path),
        "GITHUB_OUTPUT": str(tmp_path / "output"),
        "GITHUB_RUN_ID": "20",
        "GITHUB_REPOSITORY": "o/r",
        "CODEMAGIC_API_TOKEN": "token",
        "WORKFLOW": MAIN,
        "SHA": "a" * 40,
        "BRANCH": "main",
        "PASSES": json.dumps({"e2e-iphone": {"key": "job-pass-iphone", "passed": False}}),
    }.items():
        monkeypatch.setenv(name, value)
    return tmp_path


def use(monkeypatch: pytest.MonkeyPatch, api: Codemagic) -> Codemagic:
    monkeypatch.setattr(urllib.request, "urlopen", api)
    return api


def outputs(job: Path) -> dict[str, str]:
    lines = (job / "output").read_text().splitlines()
    return dict(line.split("=", 1) for line in lines)


def handed(job: Path) -> dict[str, str]:
    codemagic.handed()
    return outputs(job)


def test_a_part_that_passes_on_codemagic_is_remembered_and_stays_off_github_s_macs(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    api = use(monkeypatch, Codemagic(["queued", "building", "finished"], groups=["nx-cache"]))
    codemagic.run("raven-iphone")
    assert outputs(job) == {"uploads": "[]", "keys": "job-pass-iphone"}
    started = next(body for verb, _, body in api.calls if verb == "POST")
    assert started == {
        "workflow_id": "raven-iphone",
        "branch": "main",
        "environment": {
            "variables": {"CI_STAGE": "e2e", "CI_SHA": "a" * 40},
            "groups": ["nx-cache"],
        },
    }
    assert handed(job)["handed"] == "[]"
    # Nothing is left to cancel.
    codemagic.stop()
    assert api.paths("POST") == [f"apps/{codemagic.APP}/builds"]


def test_a_group_codemagic_does_not_have_is_never_asked_for(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    api = use(monkeypatch, Codemagic(["finished"]))
    codemagic.run("raven-iphone")
    started = next(body for verb, _, body in api.calls if verb == "POST")
    assert started["environment"]["groups"] == []


@pytest.mark.parametrize("refusal", [402, 400, 401, 404, 500])
def test_a_start_codemagic_refuses_goes_to_github_after_one_try(
    job: Path, monkeypatch: pytest.MonkeyPatch, refusal: int
):
    api = use(monkeypatch, Codemagic(["finished"], refusal=refusal))
    codemagic.run("raven-iphone")
    codemagic.run("raven-mac")
    assert handed(job) == {
        "uploads": "[]",
        "keys": "",
        "handed": '["raven-iphone", "raven-mac"]',
        "apple": "true",
    }
    # Asked once a part: a start tried twice could make two builds.
    assert len(api.paths("POST")) == 2


def test_out_of_minutes_says_so(
    job: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
):
    use(monkeypatch, Codemagic(["finished"], refusal=402))
    codemagic.run("raven-iphone")
    assert "raven-iphone runs on GitHub::Codemagic has no build minutes left" in (
        capsys.readouterr().out
    )


def test_a_run_with_no_token_calls_nothing_and_goes_to_github(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("CODEMAGIC_API_TOKEN", "")
    api = use(monkeypatch, Codemagic(["finished"]))
    codemagic.run("wren-mac")
    assert api.calls == []
    result = handed(job)
    # The job for Apple's devices has nothing to do.
    assert (result["handed"], result["apple"]) == ('["wren-mac"]', "false")


def test_a_check_that_fails_on_codemagic_fails_the_job(job: Path, monkeypatch: pytest.MonkeyPatch):
    use(monkeypatch, Codemagic(["building", "failed"], failed="🎬 Flows"))
    with pytest.raises(SystemExit, match="raven-iphone failed on Codemagic::🎬 Flows"):
        codemagic.run("raven-iphone")
    assert handed(job)["handed"] == "[]"


@pytest.mark.parametrize(
    ("status", "failed"),
    [("failed", "🧰 Set up the Mac"), ("canceled", ""), ("timeout", ""), ("skipped", "")],
)
def test_a_build_that_ends_short_of_a_verdict_goes_to_github(
    job: Path, monkeypatch: pytest.MonkeyPatch, status: str, failed: str
):
    use(monkeypatch, Codemagic([status], failed=failed))
    codemagic.run("raven-iphone")
    assert handed(job)["handed"] == '["raven-iphone"]'


def test_a_build_kept_in_line_is_canceled_and_goes_to_github(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    api = use(monkeypatch, Codemagic(["queued"]))
    before = codemagic.time.time()
    codemagic.run("raven-iphone")
    waited = codemagic.time.time() - before
    assert codemagic.QUEUE_LIMIT <= waited <= codemagic.QUEUE_LIMIT + 2 * STATUS_PAUSE
    assert api.paths("POST")[-1] == "builds/b1/cancel"
    assert handed(job)["handed"] == '["raven-iphone"]'


def test_no_build_starts_that_the_job_could_not_outlast(job: Path, monkeypatch: pytest.MonkeyPatch):
    api = use(monkeypatch, Codemagic(["finished"]))
    codemagic.time_left()
    codemagic.time.sleep(codemagic.JOB_LIMIT - codemagic.BUILD_LIMIT + 1)
    codemagic.run("raven-iphone")
    assert api.calls == []
    assert handed(job)["handed"] == '["raven-iphone"]'


def test_a_canceled_job_stops_the_build_it_waited_for(job: Path, monkeypatch: pytest.MonkeyPatch):
    api = use(monkeypatch, Codemagic(["building"]))
    codemagic.start("raven-iphone")
    codemagic.stop()
    codemagic.stop()
    assert api.paths("POST")[1:] == ["builds/b1/cancel"]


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
    codemagic.run("raven-apple-tv")
    assert json.loads(outputs(job)["uploads"]) == APPLE_TV
    for artifact in APPLE_TV:
        assert (job / "handoff" / artifact / "app.zip").read_text() == artifact


def test_a_build_missing_an_artifact_goes_to_github(job: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("WORKFLOW", PULL_REQUEST)
    api = use(monkeypatch, Codemagic(["finished"]))
    api.artifacts = bundle(job, APPLE_TV[:1])
    codemagic.run("raven-apple-tv")
    assert outputs(job)["uploads"] == "[]"
    assert handed(job)["handed"] == '["raven-apple-tv"]'


def test_a_build_with_no_bundle_goes_to_github(job: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("WORKFLOW", PULL_REQUEST)
    use(monkeypatch, Codemagic(["finished"]))
    codemagic.run("raven-apple-tv")
    assert handed(job)["handed"] == '["raven-apple-tv"]'


def found(run: str, *keys: str) -> str:
    return json.dumps(
        {key: {"key": f"pass-{key}", "passed": True, "run": run, "sha": "b"} for key in keys}
    )


def test_work_an_earlier_run_did_is_uploaded_again_with_no_build(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("WORKFLOW", PULL_REQUEST)
    monkeypatch.setenv("PASSES", found("7", "build-apple-tv"))
    asked: list[list[str]] = []
    done = type("Done", (), {"returncode": 0})
    monkeypatch.setattr(
        codemagic.subprocess, "run", lambda command, check: asked.append(command) or done
    )
    api = use(monkeypatch, Codemagic(["finished"]))
    codemagic.run("raven-apple-tv")
    assert api.calls == []
    assert [command[command.index("--name") + 1] for command in asked] == [
        f"{artifact}-b" for artifact in APPLE_TV
    ]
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
    done = type("Done", (), {"returncode": 0})
    monkeypatch.setattr(codemagic.subprocess, "run", lambda command, check: done)
    api = use(monkeypatch, Codemagic(["finished"]))
    api.artifacts = bundle(job, ["raven-player-darwin-arm64"])
    codemagic.run("raven-mac")
    assert len(json.loads(outputs(job)["uploads"])) == 4
    assert outputs(job)["keys"] == "pass-desktop-app"


def test_a_run_started_again_never_reads_its_own_lost_artifacts(
    job: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("WORKFLOW", PULL_REQUEST)
    monkeypatch.setenv("PASSES", found("20", "build-iphone"))
    api = use(monkeypatch, Codemagic(["finished"], refusal=402))
    codemagic.run("raven-iphone")
    assert len(api.paths("POST")) == 1
