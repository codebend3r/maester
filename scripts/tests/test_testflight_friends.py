"""What `testflight_friends.py` asks App Store Connect for, against a stand-in for it."""

from typing import Any

import pytest

import app_store_connect
import testflight_friends
from app_store_connect import AppleError, AppleUnavailable
from testflight_friends import hand_over, main

BUILD = "2612280125"


class Apple:
    """A stand-in App Store Connect: one app, its groups, and a build that moves through states.

    Each entry of `states` is what one look at the build finds: None before it is listed, else its
    processing state and where it stands with outside testers. The last one stays.
    """

    def __init__(self, states: list[Any], groups: tuple[str, ...] = ("Friends",)):
        self.states = states
        self.groups = groups
        self.writes: list[tuple[str, str]] = []
        self.bodies: dict[str, Any] = {}
        self.looks: list[str] = []

    def __call__(self, method: str, path: str, body: dict[str, Any] | None) -> dict[str, Any]:
        if method != "GET":
            self.writes.append((method, path))
            self.bodies[path] = body
            return {"data": {"attributes": {"betaReviewState": "WAITING_FOR_REVIEW"}}}
        if path.startswith("apps?"):
            return {"data": [{"id": "app1"}] if "tv.maester.raven" in path else []}
        if path.startswith("betaGroups?"):
            return {
                "data": [{"id": f"id-{name}", "attributes": {"name": name}} for name in self.groups]
            }
        assert path.startswith("builds?")
        self.looks.append(path)
        state = self.states.pop(0) if len(self.states) > 1 else self.states[0]
        if isinstance(state, Exception):
            raise state
        if state is None:
            return {"data": []}
        processing, outside = state
        return {
            "data": [{"id": "build1", "attributes": {"processingState": processing}}],
            "included": [{"attributes": {"externalBuildState": outside}}],
        }


ADD = ("POST", "betaGroups/id-Friends/relationships/builds")
NOTIFY = ("PATCH", "buildBetaDetails/build1")
SUBMIT = ("POST", "betaAppReviewSubmissions")


@pytest.fixture(autouse=True)
def no_waiting(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(app_store_connect.time, "sleep", lambda _: None)


def send(apple: Apple, **changes: str) -> str:
    named = {"bundle": "tv.maester.raven", "platform": "ios", "build": BUILD} | changes
    return hand_over(apple, **named)


def test_a_new_version_goes_to_the_friends_and_to_apples_review():
    apple = Apple([("VALID", "READY_FOR_BETA_SUBMISSION")])
    assert send(apple) == "WAITING_FOR_REVIEW"
    assert apple.writes == [NOTIFY, ADD, SUBMIT]
    assert apple.bodies[NOTIFY[1]]["data"]["attributes"] == {"autoNotifyEnabled": True}
    assert apple.bodies[ADD[1]] == {"data": [{"type": "builds", "id": "build1"}]}
    assert apple.bodies[SUBMIT[1]]["data"]["relationships"]["build"]["data"]["id"] == "build1"


def test_it_waits_for_apple_to_list_and_process_the_build():
    apple = Apple(
        [
            None,
            ("PROCESSING", "PROCESSING"),
            AppleUnavailable("503"),
            ("VALID", "PROCESSING"),
            ("VALID", "READY_FOR_BETA_SUBMISSION"),
        ]
    )
    send(apple)
    assert apple.writes == [NOTIFY, ADD, SUBMIT]


@pytest.mark.parametrize("state", ["WAITING_FOR_BETA_REVIEW", "BETA_APPROVED", "IN_BETA_TESTING"])
def test_a_build_past_submission_is_not_submitted_again(state: str):
    apple = Apple([("VALID", state)])
    assert send(apple) == state
    assert SUBMIT not in apple.writes


def test_a_build_the_group_itself_sends_to_review_is_not_submitted_twice():
    apple = Apple([("VALID", "READY_FOR_BETA_SUBMISSION"), ("VALID", "WAITING_FOR_BETA_REVIEW")])
    assert send(apple) == "WAITING_FOR_BETA_REVIEW"
    assert apple.writes == [NOTIFY, ADD]


@pytest.mark.parametrize(("platform", "named"), [("ios", "=IOS"), ("tvos", "=TV_OS")])
def test_it_asks_for_the_one_build_it_was_given(platform: str, named: str):
    # The iPhone's and the Apple TV's builds share an app, so the number alone could be either.
    apple = Apple([("VALID", "BETA_APPROVED")])
    send(apple, platform=platform)
    assert all(BUILD in look and named in look for look in apple.looks)


@pytest.mark.parametrize(
    ("apple", "said"),
    [
        (Apple([("INVALID", "PROCESSING_EXCEPTION")]), "INVALID"),
        (Apple([("VALID", "MISSING_EXPORT_COMPLIANCE")]), "MISSING_EXPORT_COMPLIANCE"),
        (Apple([None]), "after 90 minutes"),
        (Apple([("VALID", "BETA_APPROVED")], groups=("Friends of friends",)), "named Friends"),
    ],
)
def test_a_build_the_friends_cannot_have_fails_and_changes_nothing(apple: Apple, said: str):
    with pytest.raises(AppleError, match=said):
        send(apple)
    assert apple.writes == []


def test_an_app_apple_does_not_know_fails():
    with pytest.raises(AppleError, match="no app"):
        send(Apple([None]), bundle="tv.maester.unknown")


def test_a_failure_fails_the_run(monkeypatch: pytest.MonkeyPatch):
    for name in ("ASC_KEY", "ASC_KEY_ID", "ASC_KEY_ISSUER_ID"):
        monkeypatch.setenv(name, "set")
    apple = Apple([("INVALID", "PROCESSING_EXCEPTION")])
    monkeypatch.setattr(testflight_friends, "connect_from_environment", lambda: apple)
    with pytest.raises(SystemExit, match="did not reach the testers"):
        main(["tv.maester.raven", "ios", BUILD])


def test_a_missing_secret_is_named(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("ASC_KEY", "set")
    monkeypatch.setenv("ASC_KEY_ID", "set")
    monkeypatch.delenv("ASC_KEY_ISSUER_ID", raising=False)
    with pytest.raises(SystemExit, match=r"Set ASC_KEY_ISSUER_ID first"):
        main(["tv.maester.raven", "ios", BUILD])
