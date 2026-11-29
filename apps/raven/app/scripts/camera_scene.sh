#!/usr/bin/env bash
# Puts a TV's QR code in front of the Android phone emulator's back camera, for the scan flows of
# raven's device app and Wren. The emulator must have started with `-camera-back virtualscene`
# (local_ci_android.sh's CAMERA, the raven-android-avd action's `camera`). The code is hung on
# the virtual scene's wall, and the emulator's own macro walks the camera to it; it ends on the
# same spot however often it plays. The code holds raven web's `/link?code=BCDFGHJK`, as a TV's
# does.
set -euo pipefail

: "${ANDROID_HOME:?set ANDROID_HOME to the Android SDK folder}"
: "${ANDROID_SERIAL:?set ANDROID_SERIAL to the Android phone emulator}"
adb="$ANDROID_HOME/platform-tools/adb"
poster="$(cd "$(dirname "$0")/../e2e/assets" && pwd)/tvCode.png"

"$adb" emu virtualscene-image wall "$poster"
"$adb" emu automation play "$ANDROID_HOME/emulator/resources/macros/Walk_to_image_room"
