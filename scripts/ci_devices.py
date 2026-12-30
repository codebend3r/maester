"""The device jobs' one table, `tooling/ci/devices.json`, and everything made from it.

    python3 scripts/ci_devices.py env <device>   the shell variables ci_device.sh runs a job with
    python3 scripts/ci_devices.py build-env <script>  the `APP_*` variables its build has on GitHub,
                                                 by its root script, for codemagic_pack.sh
    python3 scripts/ci_devices.py write          rewrites what the table makes: each device's
                                                 suites in tooling/ci/jobSuites.json, its `ci:*`
                                                 root script and docs/ci-commands.md's device table

`tests/test_ci_devices.py` fails when a written file is not what `write` makes, and
`tests/test_native_ci.py` holds the workflows' device jobs to the table.
"""

import json
import shlex
import subprocess
import sys
from pathlib import Path
from typing import Literal, TypedDict

ROOT = Path(__file__).resolve().parents[1]
DEVICES_FILE = ROOT / "tooling/ci/devices.json"
SUITES_FILE = ROOT / "tooling/ci/jobSuites.json"
PACKAGE_FILE = ROOT / "package.json"
DOC_FILE = ROOT / "docs/ci-commands.md"
PULL_REQUEST = "pull-request-checks.yml"
MAIN = "e2e-tests.yml"
DRIVER = "bash scripts/ci_device.sh"
DOC_START = "<!-- devices: written by scripts/ci_devices.py, never by hand -->"
DOC_END = "<!-- /devices -->"

Platform = Literal["ios", "tvos", "android-tv"]


class Device(TypedDict, total=False):
    product: str
    label: str
    group: Literal["app", "music"]
    project: str
    dir: str
    platform: Platform
    sharesBuildOf: str
    buildTarget: str
    e2eTarget: str
    artifact: str
    bundle: str
    simulator: str
    deviceType: str
    xcodeProject: str
    podsTarget: str
    avd: str
    avdTarget: str
    avdProfile: str
    avdCamera: str
    appId: str
    logs: str
    script: str
    summary: str


# Each group's emoji: Raven's jobs wear the clapperboard, Wren's its musical note.
EMOJI = {"app": "🎬", "music": "🎵"}
# Each platform's simulator SDK and runtime; Android has neither.
APPLE = {"ios": ("iphonesimulator", "iOS"), "tvos": ("appletvsimulator", "tvOS")}
# The steps each platform's driver runs, in order, and what it needs beyond the core tools.
STEPS = {
    "ios": ("tools", "simulator", "build", "pods", "install", "e2e"),
    "tvos": ("tools", "build", "pods", "simulator", "install", "e2e"),
    "android-tv": ("tools", "emulator", "build", "emulator_wait", "install", "e2e"),
}
NEEDS = {
    "ios": "macOS and Xcode",
    "tvos": "macOS and Xcode",
    "android-tv": "The Android SDK and its emulator",
}
SIMULATOR_TYPE = "com.apple.CoreSimulator.SimDeviceType."


def devices() -> dict[str, Device]:
    return json.loads(DEVICES_FILE.read_text())


def builds() -> dict[str, Device]:
    """The devices that build an app of their own; an iPad runs its iPhone's build."""
    return {key: device for key, device in devices().items() if "sharesBuildOf" not in device}


def build_key(key: str) -> str:
    """What a device's build is remembered under once it passes, and the id of the job that makes it,
    unless Apple's one job does."""
    return f"build-{key}"


def e2e_job(key: str) -> str:
    """The same for a device's suite: its key, and its job's id or its step's in Apple's one job."""
    return f"e2e-{key}"


def build_name(device: Device) -> str:
    return f"{EMOJI[device['group']]} Build {device['product']} {device['label']}"


def e2e_name(device: Device) -> str:
    return f"{EMOJI[device['group']]} E2E {device['product']} {device['label']}"


def build_command(device: Device) -> str:
    return f"bunx nx run {device['project']}:{device['buildTarget']} --excludeTaskDependencies"


def flows_command(device: Device) -> str:
    return f"bunx nx run {device['project']}:{device['e2eTarget']}"


def is_apple(device: Device) -> bool:
    return device["platform"] in APPLE


def build_env(device: Device) -> dict[str, str]:
    """A build's `APP_*` variables in pull-request-checks.yml, its job's or its step's."""
    env = {
        "APP_SETUP": device["platform"],
        "APP_PROJECT": device["dir"],
        "APP_BUILD": build_command(device),
        "APP_ARTIFACT": device["artifact"],
        "APP_BUNDLE": device.get("bundle", ""),
    }
    if not is_apple(device):
        return env
    env["APP_RUNTIME"] = APPLE[device["platform"]][1]
    if device["platform"] == "tvos":
        env["APP_TEST_PROJECT"] = "true"
    if device.get("xcodeProject", "Raven") != "Raven":
        env["APP_XCODE_PROJECT"] = device["xcodeProject"]
    if device.get("podsTarget", "raven") != "raven":
        env["APP_PODS_TARGET"] = device["podsTarget"]
    return env


def e2e_env(device: Device) -> dict[str, str]:
    """A suite's `APP_*` variables in e2e-tests.yml, its job's or its step's, beside the plan's `BUILD_*`."""
    env = {
        "APP_SETUP": device["platform"],
        "APP_PROJECT": device["dir"],
        "APP_ARTIFACT": device["artifact"],
        "APP_BUNDLE": device.get("bundle", ""),
        "APP_FLOWS": flows_command(device),
        "APP_LOGS": device["logs"],
    }
    if is_apple(device):
        sdk, runtime = APPLE[device["platform"]]
        return {
            **env,
            "APP_SIMULATOR": device["simulator"],
            "APP_SDK": sdk,
            "APP_RUNTIME": runtime,
            "APP_DEVICE_TYPE": SIMULATOR_TYPE + device["deviceType"],
        }
    return {
        **env,
        "APP_AVD_TARGET": device["avdTarget"],
        "APP_AVD_PROFILE": device["avdProfile"],
        "APP_AVD_CAMERA": device["avdCamera"],
        "ANDROID_SERIAL": "emulator-5554",
    }


def shell_env(key: str) -> str:
    """The variables the local driver for this device's platform reads (scripts/ci_device.sh)."""
    device = devices()[key]
    platform = device["platform"]
    names = {
        "JOB": device["script"],
        "CI_PLATFORM": platform,
        "DEVICE": device["label"],
        "APP_DIR": device["dir"],
        "BUILD_TARGET": f"{device['project']}:{device['buildTarget']}",
        "E2E_TARGET": f"{device['project']}:{device['e2eTarget']}",
    }
    if is_apple(device):
        names |= {
            "APP": f"{device['dir']}/{device['bundle']}",
            "SIMULATOR": device["simulator"],
            "CI_TYPE": device["deviceType"],
            "XCODE_PROJECT": device.get("xcodeProject", "Raven"),
        }
    if platform == "ios":
        names["FAMILY"] = "iPad" if device["deviceType"].startswith("iPad") else "iPhone"
    if platform == "android-tv":
        names |= {
            "AVD": device["avd"],
            "IMAGE": f"system-images;android-36;{device['avdTarget']};arm64-v8a",
            "PROFILE": device["avdProfile"],
            "CAMERA": device["avdCamera"],
            "APK": f"{device['dir']}/android/app/build/outputs/apk/release/app-release.apk",
            "APP_ID": device["appId"],
        }
    return "".join(f"{name}={shlex.quote(value)}\n" for name, value in names.items())


def exported_build_env(script: str) -> str:
    device = next(device for device in devices().values() if device["script"] == script)
    return "".join(
        f"export {name}={shlex.quote(value)}\n" for name, value in build_env(device).items()
    )


def job_suites(current: dict[str, dict]) -> dict[str, dict]:
    """jobSuites.json with each device's suites first, as the table orders them, then the rest."""
    table = devices()
    made = {
        MAIN: {
            e2e_job(key): {"projects": [device["project"]], "targets": [device["e2eTarget"]]}
            for key, device in table.items()
        },
        PULL_REQUEST: {
            build_key(key): {"projects": [device["project"]], "targets": [device["buildTarget"]]}
            for key, device in builds().items()
        },
    }
    return {
        workflow: {
            **made.get(workflow, {}),
            **{job: suite for job, suite in jobs.items() if job not in made.get(workflow, {})},
        }
        for workflow, jobs in current.items()
    }


def root_scripts(current: dict[str, str]) -> dict[str, str]:
    """The root scripts with every device's `ci:*` in the place the first one held."""
    made = {device["script"]: f"{DRIVER} {key}" for key, device in devices().items()}

    def is_device(name: str) -> bool:
        return name in made or current[name].startswith(f"{DRIVER} ")

    names = list(current)
    first = next((index for index, name in enumerate(names) if is_device(name)), len(names))
    kept = {name: current[name] for name in names if not is_device(name)}
    before = {name: command for name, command in kept.items() if names.index(name) < first}
    after = {name: command for name, command in kept.items() if names.index(name) > first}
    return {**before, **made, **after}


def doc_table() -> str:
    rows = [
        (
            f"`bun {device['script']}`",
            " ".join(f"`{step}`" for step in STEPS[device["platform"]]),
            NEEDS[device["platform"]],
            device["summary"],
        )
        for device in devices().values()
    ]
    header = ("Command", "Steps", "Needs", "What it runs")
    lines = [header, ("---",) * len(header), *rows]
    return "\n".join(f"| {' | '.join(cells)} |" for cells in lines)


def doc(current: str) -> str:
    start = current.index(DOC_START) + len(DOC_START)
    end = current.index(DOC_END)
    return f"{current[:start]}\n\n{doc_table()}\n\n{current[end:]}"


def dumps(value: object) -> str:
    return json.dumps(value, indent=2, ensure_ascii=False) + "\n"


def written() -> dict[Path, str]:
    """Each file `write` makes, with what it holds once written."""
    package = json.loads(PACKAGE_FILE.read_text())
    package["scripts"] = root_scripts(package["scripts"])
    return {
        SUITES_FILE: dumps(job_suites(json.loads(SUITES_FILE.read_text()))),
        PACKAGE_FILE: dumps(package),
        DOC_FILE: doc(DOC_FILE.read_text()),
    }


def write() -> None:
    files = written()
    for path, text in files.items():
        path.write_text(text)
    # oxfmt lays the JSON and the table out as the format check wants them.
    subprocess.run(["bunx", "oxfmt", *map(str, files)], cwd=ROOT, check=True)


def main() -> None:
    match sys.argv[1:]:
        case ["env", key]:
            sys.stdout.write(shell_env(key))
        case ["build-env", script]:
            sys.stdout.write(exported_build_env(script))
        case ["write"]:
            write()
        case _:
            sys.exit(__doc__)


if __name__ == "__main__":
    main()
