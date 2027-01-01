"""A suite on Xcode Cloud: what the Mac's script runs, and how `xcode_cloud.py` starts and reads it."""

import io
import json
import os
import re
import subprocess
import urllib.request
from pathlib import Path
from typing import Any

import pytest
from ci_workflows import ROOT

import app_store_connect
import xcode_cloud
from app_store_connect import AppleError, AppleUnavailable

CLOUD = ROOT / "tooling/ci/xcode-cloud"
SCRIPT = CLOUD / "ci_scripts/ci_pre_xcodebuild.sh"
BRANCH = "xcode-cloud/e2e-ipad-player/7-1"
COMMIT = "a" * 40
PRODUCT = json.loads(xcode_cloud.MANIFEST.read_text())["targets"][0]["id"]


@pytest.fixture
def mac(tmp_path: Path) -> Path:
    """The tools the script looks at a Mac with, and a brew that ends the run as it would install."""
    for name in ("sw_vers", "sysctl", "xcodebuild", "xcrun", "launchctl"):
        (tmp_path / name).write_text("#!/bin/bash\n")
    (tmp_path / "brew").write_text(
        '#!/bin/bash\n[ "$1" = --prefix ] && exit 0\necho "brew $*"\nexit 9\n'
    )
    for tool in tmp_path.iterdir():
        tool.chmod(0o755)
    return tmp_path


def run_script(mac: Path, branch: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["bash", str(SCRIPT)],
        env={"PATH": f"{mac}:{os.environ['PATH']}", "CI_BRANCH": branch},
        capture_output=True,
        text=True,
        check=False,
    )


@pytest.mark.parametrize("branch", ["main", "xcode-cloud-runners", ""])
def test_a_branch_that_names_no_suite_only_looks_at_the_mac(mac: Path, branch: str):
    done = run_script(mac, branch)
    assert done.returncode == 0, done.stderr
    assert "names no suite" in done.stdout
    assert "brew install" not in done.stdout


def test_a_job_that_is_no_devices_installs_nothing(mac: Path):
    done = run_script(mac, "xcode-cloud/e2e-toaster/7-1")
    assert done.returncode not in (0, 9)
    assert "brew install" not in done.stdout


def test_a_suite_installs_the_node_the_workflows_pin(mac: Path):
    done = run_script(mac, BRANCH)
    assert done.returncode == 9, done.stderr
    workflow = (ROOT / ".github/workflows/e2e-tests.yml").read_text()
    pinned = re.search(r"APP_NODE_VERSION: (\d+)", workflow)
    assert pinned
    assert f"brew install node@{pinned[1]} openjdk python3" in done.stdout


@pytest.mark.parametrize(
    ("name", "shape"),
    [
        ("bun_version", r"\d+\.\d+\.\d+"),
        ("maestro_version", r"\d+\.\d+\.\d+"),
        ("maestro_sha", r"[0-9a-f]{64}"),
    ],
)
def test_the_versions_are_read_from_where_they_are_pinned(name: str, shape: str):
    pins = re.search(r"^bun_version=.*?^maestro_sha=[^\n]*", SCRIPT.read_text(), re.S | re.M)
    assert pins
    read = subprocess.run(
        ["bash", "-c", f'{pins[0]}\necho "${name}"'],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    assert re.fullmatch(shape, read.stdout.strip())


def test_xcode_cloud_can_run_the_script():
    assert os.access(SCRIPT, os.X_OK)
    assert (xcode_cloud.PROJECT / "xcshareddata/xcschemes/MaesterCloud.xcscheme").is_file()


def entry(id: str, **attributes: str) -> dict[str, Any]:
    return {"id": id, "attributes": attributes}


class Apple:
    """Xcode Cloud as its API answers: the branch on the second page, and a build that ends."""

    def __init__(self, *, status: str = "SUCCEEDED", commit: str = COMMIT):
        self.started: list[dict[str, Any]] = []
        self.outages = 1
        self.polls = 0
        self.status = status
        self.commit = commit

    def __call__(self, method: str, path: str, body: dict[str, Any] | None) -> dict[str, Any]:
        if method == "POST":
            assert path == "ciBuildRuns"
            assert body
            self.started.append(body["data"]["relationships"])
            return {"data": {"id": "build"}}
        path, _, query = path.partition("?")
        if path == "ciBuildRuns/build":
            return {"data": {"attributes": self.build()}}
        if path == "scmRepositories/repo/gitReferences" and "cursor=2" not in query:
            following = f"https://api.appstoreconnect.apple.com/v1/{path}?cursor=2&limit=200"
            other = entry("other", canonicalName="refs/heads/main")
            return {"data": [other], "links": {"next": following}}
        return {"data": self.answers()[path]}

    def answers(self) -> dict[str, Any]:
        return {
            f"ciProducts/{PRODUCT}/workflows": [
                entry("other", name="Another"),
                entry("flow", name="Default"),
            ],
            "ciWorkflows/flow/repository": {"id": "repo"},
            "scmRepositories/repo/gitReferences": [
                entry("branch", canonicalName=f"refs/heads/{BRANCH}")
            ],
            "ciBuildRuns/build/actions": [entry("action")],
            "ciBuildActions/action/issues": [entry("i", issueType="ERROR", message="Exit 1")],
            "ciBuildActions/action/artifacts": [
                entry("p", fileType="XCODEBUILD_PRODUCTS", fileName="products.zip"),
                entry("l", fileType="LOG_BUNDLE", fileName="logs.zip", downloadUrl="https://logs"),
            ],
        }

    def build(self) -> dict[str, Any]:
        self.polls += 1
        if self.outages:
            self.outages -= 1
            raise AppleUnavailable("GET ciBuildRuns: 503")
        ended = self.polls > 3
        return {
            "number": 5,
            "executionProgress": "COMPLETE" if ended else "RUNNING",
            "completionStatus": self.status if ended else None,
            "sourceCommit": {"commitSha": self.commit},
        }


@pytest.fixture(autouse=True)
def quick(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(app_store_connect.time, "sleep", lambda _: None)
    monkeypatch.setattr(urllib.request, "urlopen", lambda url, timeout: io.BytesIO(b"zip"))


def test_a_suite_that_passes_is_built_from_its_own_branch(tmp_path: Path):
    apple = Apple()
    xcode_cloud.run(apple, branch=BRANCH, commit=COMMIT, logs=tmp_path / "logs")
    (started,) = apple.started
    assert started["workflow"]["data"]["id"] == "flow"
    assert started["sourceBranchOrTag"]["data"]["id"] == "branch"
    assert [file.name for file in (tmp_path / "logs").iterdir()] == ["logs.zip"]


@pytest.mark.parametrize(
    ("apple", "why"),
    [
        (Apple(status="FAILED"), "ended as FAILED"),
        (Apple(status="CANCELED"), "ended as CANCELED"),
        (Apple(commit="b" * 40), "tested bbb"),
    ],
)
def test_a_suite_fails_unless_its_own_commit_passed(tmp_path: Path, apple: Apple, why: str):
    with pytest.raises(AppleError, match=why):
        xcode_cloud.run(apple, branch=BRANCH, commit=COMMIT, logs=tmp_path)
    assert (tmp_path / "logs.zip").read_bytes() == b"zip"


def test_logs_that_cannot_be_had_fail_no_suite(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    def refuse(url: str, timeout: int):
        raise OSError("gone")

    monkeypatch.setattr(urllib.request, "urlopen", refuse)
    xcode_cloud.run(Apple(), branch=BRANCH, commit=COMMIT, logs=tmp_path)


def test_a_branch_apple_never_sees_starts_nothing(tmp_path: Path):
    apple = Apple()
    with pytest.raises(AppleError, match="had not seen"):
        xcode_cloud.run(apple, branch="xcode-cloud/e2e-iphone/1", commit=COMMIT, logs=tmp_path)
    assert apple.started == []
