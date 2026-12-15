import json

import pytest

from ci_devices import (
    DOC_END,
    DOC_FILE,
    DOC_START,
    PACKAGE_FILE,
    STEPS,
    SUITES_FILE,
    builds,
    devices,
    doc_table,
    shell_env,
    written,
)


def table_rows(text: str) -> list[list[str]]:
    """A markdown table's rows, each cell stripped, so a formatter's padding never counts."""
    return [
        [cell.strip() for cell in line.strip().strip("|").split("|")]
        for line in text.splitlines()
        if line.startswith("|") and not set(line) <= set("|- ")
    ]


def test_job_suites_are_what_the_table_makes():
    made = json.loads(written()[SUITES_FILE])
    assert json.loads(SUITES_FILE.read_text()) == made, (
        "tooling/ci/jobSuites.json is stale: python3 scripts/ci_devices.py write"
    )


def test_root_scripts_are_what_the_table_makes():
    made = json.loads(written()[PACKAGE_FILE])["scripts"]
    assert json.loads(PACKAGE_FILE.read_text())["scripts"] == made, (
        "package.json's ci:* scripts are stale: python3 scripts/ci_devices.py write"
    )


def test_the_doc_table_is_what_the_table_makes():
    text = DOC_FILE.read_text()
    between = text[text.index(DOC_START) + len(DOC_START) : text.index(DOC_END)]
    assert table_rows(between) == table_rows(doc_table()), (
        "docs/ci-commands.md's device table is stale: python3 scripts/ci_devices.py write"
    )


def test_every_device_names_a_platform_with_a_driver_and_a_build_that_exists():
    table = devices()
    assert all(device["platform"] in STEPS for device in table.values())
    shared = {
        key: device["sharesBuildOf"] for key, device in table.items() if "sharesBuildOf" in device
    }
    assert all(build in builds() for build in shared.values())
    # A device on another's build runs the very build that device makes.
    assert all(
        (table[key]["project"], table[key]["buildTarget"], table[key]["artifact"])
        == (table[build]["project"], table[build]["buildTarget"], table[build]["artifact"])
        for key, build in shared.items()
    )


def test_every_device_has_its_own_root_script_simulator_and_logs():
    table = devices().values()
    for field in ("script", "logs"):
        values = [device[field] for device in table]
        assert len(values) == len(set(values)), field
    simulators = [device["simulator"] for device in table if "simulator" in device]
    assert len(simulators) == len(set(simulators))


@pytest.mark.parametrize("key", sorted(devices()))
def test_the_driver_gets_every_variable_its_platform_reads(key: str):
    names = {line.split("=", 1)[0] for line in shell_env(key).splitlines()}
    common = {"JOB", "CI_PLATFORM", "DEVICE", "APP_DIR", "BUILD_TARGET", "E2E_TARGET"}
    apple = {"APP", "SIMULATOR", "CI_TYPE", "XCODE_PROJECT"}
    android = {"AVD", "IMAGE", "PROFILE", "CAMERA", "APK", "APP_ID"}
    platform = devices()[key]["platform"]
    expected = {
        "ios": common | apple | {"FAMILY"},
        "tvos": common | apple,
        "android-tv": common | android,
    }[platform]
    assert names == expected
