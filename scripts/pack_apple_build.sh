#!/usr/bin/env bash
# Packs a device app's simulator build for the end to end job to unpack, as its artifacts hold it:
#
#   APP_PROJECT=... APP_BUNDLE=... bash scripts/pack_apple_build.sh <folder>
#
# GitHub's build (raven-app-build) and Codemagic's (codemagic_pack.sh) both run it, so either's
# build can be tested by either.
set -euo pipefail

out="$(cd "$1" && pwd)"
cd "$(dirname "$0")/../$APP_PROJECT"

# Zipped as Finder would, which keeps the execute bits an artifact drops, so the unzipped app
# still launches.
ditto -c -k --keepParent "$APP_BUNDLE" "$out/simulator-app.zip"

# What the Siri Remote's flow reads beside the app, the build target's other Nx outputs: the Xcode
# project, the remote test target, the pods' support files and the two lockfiles.
if [ "${APP_TEST_PROJECT:-}" = true ]; then
  tar -czf "$out/remote-test-project.tgz" ios/Podfile.lock ios/Pods/Manifest.lock "ios/Pods/Target Support Files/Pods-${APP_PODS_TARGET:-raven}" "ios/${APP_XCODE_PROJECT:-Raven}.xcodeproj" "ios/${APP_XCODE_PROJECT:-Raven}RemoteTests"
fi
