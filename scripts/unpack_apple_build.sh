#!/usr/bin/env bash
# Puts a device app's simulator build, downloaded from the pull request that made it, back where the
# build left it, so its suite compiles no app:
#
#   CI_SCRIPT=ci:raven:ios bash scripts/unpack_apple_build.sh <folder>
#
# The folder holds what pack_apple_build.sh packed, for the device whose root script CI_SCRIPT names.
set -euo pipefail

packed="$(cd "$1" && pwd)"
cd "$(dirname "$0")/.."
eval "$(python3 scripts/ci_devices.py build-env "${CI_SCRIPT:?The root script of the device}")"
products="$APP_PROJECT/$(dirname "$APP_BUNDLE")"
mkdir -p "$products"
# The zip keeps the execute bits.
ditto -x -k "$packed/simulator-app.zip" "$products"
if [ "${APP_TEST_PROJECT:-}" = true ]; then
  tar -xzf "$packed/remote-test-project.tgz" -C "$APP_PROJECT"
fi
