"""A pull request's checks, and the end to end run started for the commit it is on."""

import calendar
import json
import time
from typing import Any

from processes import said_by

EVERY = 30
CHECKS = "name,bucket,state,startedAt,completedAt,link"
E2E_RUN = ("--workflow", "e2e-tests.yml", "--event", "workflow_dispatch", "--limit", "1")
# What GitHub calls a job's end, in the words `gh pr checks` uses; any other is a failure.
ENDED = {"success": "pass", "skipped": "skipping", "cancelled": "cancel"}
GOING = {"in_progress": "running"}


def gh(*args: str) -> Any:
    """What `gh` answers, or None when it could not be had."""
    try:
        return json.loads(said_by("gh", *args))
    except ValueError:
        return None


def when(text: str | None) -> float | None:
    # A job that has not begun is given a time in the year 1.
    if not text or text.startswith("0001"):
        return None
    return calendar.timegm(time.strptime(text, "%Y-%m-%dT%H:%M:%SZ"))


def job(facts: dict[str, Any], state: str, link: str) -> dict[str, Any]:
    started, ended = when(facts["startedAt"]), when(facts["completedAt"])
    return {"name": facts["name"], "state": state, "started": started, "ended": ended, "link": link}


def check(facts: dict[str, Any]) -> dict[str, Any]:
    state = "running" if facts["state"] == "IN_PROGRESS" else facts["bucket"]
    return job(facts, state, facts["link"])


def suite(facts: dict[str, Any]) -> dict[str, Any]:
    is_over = facts["status"] == "completed"
    going = GOING.get(facts["status"], "pending")
    return job(facts, ENDED.get(facts["conclusion"], "fail") if is_over else going, facts["url"])


def e2e_jobs(pull: dict[str, Any]) -> list[dict[str, Any]] | None:
    branch = ("--branch", pull["headRefName"])
    (run, *_) = gh("run", "list", *E2E_RUN, *branch, "--json", "databaseId,headSha") or [None]
    if not run or run["headSha"] != pull["headRefOid"]:
        return None
    found = gh("run", "view", str(run["databaseId"]), "--json", "jobs") or {"jobs": []}
    return [suite(facts) for facts in found["jobs"]]


class PullRequest:
    def __init__(self, number: str):
        self.number = number
        self.asked = 0.0
        self.last: dict[str, Any] | None = None

    def read(self) -> dict[str, Any] | None:
        """What GitHub says, asked twice a minute, or what it last said when it does not answer."""
        if time.time() - self.asked >= EVERY:
            self.asked = time.time()
            self.last = self.ask() or self.last
        return self.last

    def ask(self) -> dict[str, Any] | None:
        pull = gh("pr", "view", self.number, "--json", "state,headRefOid,headRefName,url")
        checks = gh("pr", "checks", self.number, "--json", CHECKS)
        if pull is None or checks is None:
            return None
        ran = [check(facts) for facts in checks if facts["bucket"] != "skipping"]
        groups = [{"title": "Checks on GitHub", "jobs": ran}]
        if jobs := e2e_jobs(pull):
            groups.append({"title": "End to end tests on GitHub", "jobs": jobs})
        return {
            "pr": self.number,
            "url": pull["url"],
            "sha": pull["headRefOid"][:9],
            "open": pull["state"] == "OPEN",
            "groups": groups,
        }
