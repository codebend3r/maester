#!/usr/bin/env bash
# Packs what a Codemagic build made for a pull request, a tar for each artifact GitHub's Mac job
# would have uploaded, named for it, which scripts/codemagic.py uploads to the pull request's run.
#
#   bash scripts/codemagic_pack.sh device | raven-mac | wren-mac
set -euo pipefail
cd "$(dirname "$0")/.."

# Only a pull request's build hands anything on.
[ "${CI_STAGE:-}" = build ] || exit 0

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
  *)
    echo "Usage: codemagic_pack.sh device | raven-mac | wren-mac" >&2
    exit 2
    ;;
esac
