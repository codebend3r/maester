"""What `testflight-release.yml` sends to TestFlight, and how each upload reaches the friends."""

from ci_workflows import ROOT, load_codemagic, load_workflow

from ci_devices import builds, is_apple


def test_a_release_sends_every_apple_device_app_to_testflight():
    workflow = load_workflow("testflight-release.yml")
    assert workflow["on"]["push"] == {"tags": ["v[0-9]+.[0-9]+.[0-9]+"]}
    job = workflow["jobs"]["testflight"]
    # A tag uploads once the repository says so; a run by hand names its tag and always does.
    assert job["if"] == "vars.TESTFLIGHT_UPLOAD == 'on' || github.event_name == 'workflow_dispatch'"
    legs = job["strategy"]["matrix"]["app"]
    parts = load_codemagic()["workflows"]
    sent = {
        (leg["platform"], leg["folder"], env["TESTFLIGHT_PROJECT"], env["TESTFLIGHT_PLATFORM"])
        for leg in legs
        for env in [parts[leg["part"]]["environment"]["vars"]]
    }
    # Every app a pull request builds for an Apple device's simulator is one a release sends.
    assert sent == {
        (facts["platform"], facts["dir"], facts["project"], facts["platform"])
        for facts in builds().values()
        if is_apple(facts)
    }
    # The key's secrets reach the steps that read them, never a whole job.
    envs = [workflow.get("env", {}), *(job.get("env", {}) for job in workflow["jobs"].values())]
    assert "ASC_KEY" not in str(envs)


def test_each_testflight_upload_is_handed_to_the_friends():
    jobs = load_workflow("testflight-release.yml")["jobs"]
    upload, friends = jobs["testflight"], jobs["friends"]
    assert friends["needs"] == "testflight"
    # The same apps, each on its own: one that failed to upload holds back no other.
    assert friends["strategy"] == upload["strategy"]
    assert friends["strategy"]["fail-fast"] == "false"
    assert friends["if"] == "${{ !cancelled() && needs.testflight.result != 'skipped' }}"
    # The number testflight.sh leaves is the number the script is given. Codemagic's part packs it
    # under the part's own name, and the action uploads it under that and the commit's.
    sent = next(step["with"] for step in upload["steps"] if "part" in step.get("with", {}))
    assert (sent["part"], sent["sha"]) == (
        "${{ matrix.app.part }}",
        "${{ steps.commit.outputs.sha }}",
    )
    assert upload["outputs"] == {"sha": sent["sha"]}
    download, hand_over = friends["steps"][1:]
    assert download["with"]["name"] == "${{ matrix.app.part }}-${{ needs.testflight.outputs.sha }}"
    pack = (ROOT / "scripts/codemagic_pack.sh").read_text()
    left = '"$TESTFLIGHT_FOLDER/build/testflight-$TESTFLIGHT_PLATFORM" build-number.txt'
    assert f'pack "$TESTFLIGHT_PART" {left}' in pack
    script = (ROOT / "apps/raven/app/scripts/testflight.sh").read_text()
    assert 'OUT="build/testflight-$PLATFORM"' in script
    assert 'echo "$GITHUB_RUN_NUMBER" >"$OUT/build-number.txt"' in script
    assert "scripts/testflight_friends.py" in hand_over["run"]
    # Each leg asks for the bundle its own app is built as.
    for leg in upload["strategy"]["matrix"]["app"]:
        config = (ROOT / leg["folder"] / "app.config.ts").read_text()
        assert f"'{leg['bundle']}'" in config, leg["name"]
