#!/usr/bin/env bash
# Sees that this Mac holds the simulators the selected Xcode's SDK builds for, downloading them
# when it does not (about 8 GB). GitHub's runners get a new Xcode before its simulators, and Xcode
# builds an iPhone, iPad or Apple TV app for no platform whose own are missing.
#
#   bash scripts/ensure_apple_platform.sh iOS           downloads what is missing
#   bash scripts/ensure_apple_platform.sh tvOS --check  only says: exits 1 when they are missing
set -euo pipefail

case "${1:-}" in
  iOS | ios) platform=iOS sdk=iphonesimulator ;;
  tvOS | tvos) platform=tvOS sdk=appletvsimulator ;;
  *)
    echo "Usage: $(basename "$0") <iOS|tvOS> [--check]" >&2
    exit 2
    ;;
esac

version="$(xcrun --sdk "$sdk" --show-sdk-version)"
has_platform() {
  xcrun simctl list -j runtimes "$platform" |
    jq -e --arg sdk "$version" 'any(.runtimes[]; .isAvailable and (.version == $sdk or (.version | startswith($sdk + "."))))' > /dev/null
}

if has_platform; then
  echo "The $platform $version simulators are here."
  exit 0
fi
[ "${2:-}" != --check ] || exit 1
echo "Downloading the $platform $version simulators"
xcodebuild -downloadPlatform "$platform"
