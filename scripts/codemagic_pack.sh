#!/usr/bin/env bash
# Packs what a Codemagic build made for GitHub, a tar for each artifact, named for it, which
# scripts/codemagic.py downloads and the codemagic action uploads to the run that asked.
#
#   bash scripts/codemagic_pack.sh device | raven-mac | wren-mac             a pull request's build
#   bash scripts/codemagic_pack.sh raven-mac-release | wren-mac-release | testflight     a release's
set -euo pipefail
cd "$(dirname "$0")/.."

# A suite hands nothing on, and neither does a build started by hand.
case "${CI_STAGE:-}" in
  build | release) ;;
  *) exit 0 ;;
esac

HANDOFF=/tmp/handoff
WORK="$(mktemp -d)"
mkdir -p "$HANDOFF"
# macOS's tar otherwise writes a `._` file beside each one that has extended attributes.
export COPYFILE_DISABLE=1

# pack <artifact> <folder> [file]: the folder's files, or the one named.
pack() { tar -cf "$HANDOFF/$1.tar" -C "$2" "${3:-.}"; }

case "$1" in
  device)
    eval "$(python3 scripts/ci_devices.py build-env "$CI_SCRIPT")"
    bash scripts/pack_apple_build.sh "$WORK"
    pack "$APP_ARTIFACT" "$WORK" simulator-app.zip
    if [ "${APP_TEST_PROJECT:-}" = true ]; then
      pack "$APP_ARTIFACT-test-project" "$WORK" remote-test-project.tgz
    fi
    ;;
  raven-mac)
    tar -cf "$WORK/raven-native-handoff.tar" libs/raven/mpv/resources/darwin-arm64 libs/raven/mpv/native-build/prefix/bin/ffmpeg
    pack raven-native-handoff "$WORK" raven-native-handoff.tar
    pack raven-native-darwin-arm64 libs/raven/mpv/resources/darwin-arm64
    pack raven-native-sources libs/raven/mpv/native-build/source-bundle
    pack raven-player-darwin-arm64 apps/raven/desktop/out/make
    ;;
  wren-mac)
    pack wren-darwin-arm64 apps/wren/wren-desktop/out/make
    ;;
  raven-mac-release)
    pack raven-player-release-darwin-arm64 apps/raven/desktop/out/release
    ;;
  wren-mac-release)
    version="$(jq -er .version apps/wren/wren-desktop/package.json)"
    cp "apps/wren/wren-desktop/out/make/dmg/darwin/arm64/wren-$version-arm64.dmg" "$WORK/"
    ditto -c -k --sequesterRsrc --keepParent \
      apps/wren/wren-desktop/out/Wren-darwin-arm64/Wren.app "$WORK/wren-$version-arm64.zip"
    pack wren-release-darwin-arm64 "$WORK"
    ;;
  testflight)
    pack "$TESTFLIGHT_PART" "$TESTFLIGHT_FOLDER/build/testflight-$TESTFLIGHT_PLATFORM" build-number.txt
    ;;
  *)
    echo "Usage: codemagic_pack.sh device | raven-mac | wren-mac | raven-mac-release | wren-mac-release | testflight" >&2
    exit 2
    ;;
esac
