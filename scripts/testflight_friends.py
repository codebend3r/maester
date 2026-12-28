"""Hands one uploaded build to the friends who test through TestFlight's public link.

    python3 scripts/testflight_friends.py tv.maester.raven ios 2612280125

Names the app, its platform (`ios` or `tvos`) and the build number `testflight.sh` uploaded it
under. Waits for Apple to process the build, adds it to the app's Friends group, has TestFlight
tell the testers, and submits it for beta review unless Apple asks for none. The testers get it
once Apple approves it. A run can be repeated: a build already submitted is not submitted again.

It reads ASC_KEY (the text of an App Store Connect API key's .p8), ASC_KEY_ID and
ASC_KEY_ISSUER_ID, the secrets `testflight-release.yml` uploads with.
"""

import os
import sys
import time
from typing import NamedTuple

from app_store_connect import AppleError, AppleUnavailable, Call, connect, get

GROUP = "Friends"
PLATFORMS = {"ios": "IOS", "tvos": "TV_OS"}

# Apple takes 5 to 30 minutes to process an upload, and now and then far longer.
PROCESSING_LIMIT = 90 * 60
POLL_EVERY = 30

PROCESSING = "PROCESSING"
VALID = "VALID"
READY_TO_SUBMIT = "READY_FOR_BETA_SUBMISSION"
# Where a build stands once nothing is left to do here: with Apple's reviewers, or past them.
HANDED_OVER = {
    "WAITING_FOR_BETA_REVIEW",
    "IN_BETA_REVIEW",
    "BETA_APPROVED",
    "READY_FOR_BETA_TESTING",
    "IN_BETA_TESTING",
}


class Build(NamedTuple):
    """A build Apple has processed: its id, and where it stands with outside testers."""

    id: str
    state: str


def app_id(call: Call, bundle: str) -> str:
    apps = get(call, "apps", {"filter[bundleId]": bundle})["data"]
    if not apps:
        raise AppleError(f"App Store Connect has no app {bundle}")
    return apps[0]["id"]


def friends_group(call: Call, app: str) -> str:
    params = {"filter[app]": app, "filter[name]": GROUP, "filter[isInternalGroup]": "false"}
    # Apple's name filter matches part of a name, so the group is picked by all of it.
    groups = [
        group
        for group in get(call, "betaGroups", params)["data"]
        if group["attributes"]["name"] == GROUP
    ]
    if not groups:
        raise AppleError(f"the app has no external TestFlight group named {GROUP}")
    return groups[0]["id"]


def processed(call: Call, *, app: str, platform: str, build: str) -> Build | None:
    """The build with this number, or None while Apple processes it."""
    params = {
        "filter[app]": app,
        "filter[version]": build,
        "filter[preReleaseVersion.platform]": PLATFORMS[platform],
        "include": "buildBetaDetail",
    }
    answer = get(call, "builds", params)
    if not answer["data"]:
        return None
    found = answer["data"][0]
    state = found["attributes"]["processingState"]
    if state == PROCESSING:
        return None
    if state != VALID:
        raise AppleError(f"Apple could not process build {build}: {state}")
    outside = answer["included"][0]["attributes"]["externalBuildState"]
    return None if outside == PROCESSING else Build(found["id"], outside)


def wait_until_processed(call: Call, *, app: str, platform: str, build: str) -> Build:
    for _ in range(PROCESSING_LIMIT // POLL_EVERY):
        try:
            found = processed(call, app=app, platform=platform, build=build)
        except AppleUnavailable as error:
            print(f"Trying again: {error}", flush=True)
            found = None
        if found:
            return found
        time.sleep(POLL_EVERY)
    raise AppleError(
        f"Apple had not processed build {build} after {PROCESSING_LIMIT // 60} minutes"
    )


def share(call: Call, *, group: str, build_id: str) -> None:
    """Adds the build to the group, whose testers TestFlight tells once they can have it."""
    # Before the group has the build, since one that needs no review reaches the testers at once.
    details = {
        "type": "buildBetaDetails",
        "id": build_id,
        "attributes": {"autoNotifyEnabled": True},
    }
    call("PATCH", f"buildBetaDetails/{build_id}", {"data": details})
    added = [{"type": "builds", "id": build_id}]
    call("POST", f"betaGroups/{group}/relationships/builds", {"data": added})


def submit_for_review(call: Call, build_id: str) -> str:
    submission = {
        "type": "betaAppReviewSubmissions",
        "relationships": {"build": {"data": {"type": "builds", "id": build_id}}},
    }
    answer = call("POST", "betaAppReviewSubmissions", {"data": submission})
    return answer["data"]["attributes"]["betaReviewState"]


def hand_over(call: Call, *, bundle: str, platform: str, build: str) -> str:
    """Gives the build to the friends, and returns where it stands with Apple."""
    app = app_id(call, bundle)
    group = friends_group(call, app)
    print(f"Waiting for Apple to process {bundle} {platform} build {build}", flush=True)
    found = wait_until_processed(call, app=app, platform=platform, build=build)
    if found.state not in HANDED_OVER | {READY_TO_SUBMIT}:
        raise AppleError(f"build {build} cannot go to outside testers: {found.state}")
    share(call, group=group, build_id=found.id)
    # Joining the group can itself put a build in review, so where it stands is read again.
    joined = wait_until_processed(call, app=app, platform=platform, build=build)
    if joined.state != READY_TO_SUBMIT:
        return joined.state
    return submit_for_review(call, joined.id)


def main(args: list[str]) -> None:
    if len(args) != 3 or args[1] not in PLATFORMS:
        sys.exit("Usage: testflight_friends.py <bundle id> <ios|tvos> <build number>")
    bundle, platform, build = args
    names = ("ASC_KEY", "ASC_KEY_ID", "ASC_KEY_ISSUER_ID")
    if missing := [name for name in names if not os.environ.get(name)]:
        sys.exit(f"Set {', '.join(missing)} first.")
    key, key_id, issuer = (os.environ[name] for name in names)
    call = connect(key=key, key_id=key_id, issuer=issuer)
    try:
        state = hand_over(call, bundle=bundle, platform=platform, build=build)
    except AppleError as error:
        sys.exit(f"{bundle} {platform} build {build} did not reach the testers: {error}")
    print(f"{bundle} {platform} build {build} is with the {GROUP} group: {state}")


if __name__ == "__main__":
    main(sys.argv[1:])
