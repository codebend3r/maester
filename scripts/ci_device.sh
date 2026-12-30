#!/usr/bin/env bash
# Runs one device's build job and its end to end job on this Mac, as CI runs them on two
# runners: the device is a key of tooling/ci/devices.json, which names everything the job
# differs by, and its root script (`bun ci:raven:ios`, `bun ci:wren:tv:tvos`, ...) runs this
# with it. Each platform's steps live in local_ci_ios.sh, local_ci_tvos.sh or
# local_ci_android.sh, and the whole job runs each step through the root script again:
#
#   bun ci:raven:ios                      every step
#   bun ci:raven:ios build                one step; docs/ci-commands.md lists each device's
#   bun ci:raven:ios e2e --verbose        a step with Nx's arguments
#
# Flows that already passed on exactly what is checked out replay from Nx's cache in seconds, before
# any simulator or emulator boots.
set -euo pipefail

DEVICE_KEY="${1:?Usage: ci_device.sh <device in tooling/ci/devices.json> [step] [nx arguments]}"
shift
SCRIPTS="$(cd "$(dirname "$0")" && pwd)"
# The driver reads the table through Python, which every Mac has, so a step needs no jq first.
eval "$(python3 "$SCRIPTS/ci_devices.py" env "$DEVICE_KEY")"

case "$CI_PLATFORM" in
  ios)
    # shellcheck source=scripts/local_ci_ios.sh
    source "$SCRIPTS/local_ci_ios.sh"
    ;;
  tvos)
    # shellcheck source=scripts/local_ci_tvos.sh
    source "$SCRIPTS/local_ci_tvos.sh"
    ;;
  android-tv)
    # shellcheck source=scripts/local_ci_android.sh
    source "$SCRIPTS/local_ci_android.sh"
    ;;
  *)
    echo "No driver for the platform $CI_PLATFORM." >&2
    exit 2
    ;;
esac

USAGE="bun $JOB"
run_steps "$@"
