#!/usr/bin/env bash
# Archives the production raven for the iPhone and iPad, or for the Apple TV, and uploads it to
# App Store Connect, where it lands in TestFlight once Apple has processed it (5 to 30 minutes).
#
#   bunx nx run @raven/app:testflight:ios
#   bunx nx run @raven/app:testflight:tvos
#
# Signing is Xcode's automatic, cloud-managed signing for the paid team, at the export alone: it
# signs with an Apple Distribution certificate Apple holds and an App Store profile, both of which
# Xcode makes the first time. The archive is built unsigned and sealed ad hoc, since signing it for
# development would make a new certificate on every fresh CI runner until the team ran out of them.
# The seal carries each bundle's entitlements, which is where the export reads them from.
# It authenticates with the App Store Connect API key when apple_team.sh's asc_auth finds an
# issuer (ASC_KEY_ISSUER_ID, or ~/.appstoreconnect/issuer_id), and with the Apple ID signed in to
# Xcode otherwise. The key needs the Admin role, which cloud signing asks for. The app record
# (bundle id tv.maester.raven, with the tvOS platform added for the Apple TV) must already exist in
# App Store Connect: the API cannot create one.
#
# Every upload of a version needs a build number above the last, so the build number is the build's
# UTC minute (yymmddHHMM), passed to app.config.ts as the run number CI would pass. It is set even
# in CI (testflight-release.yml), where Actions' own GITHUB_RUN_NUMBER counts runs and would fall
# below every earlier upload. An upload leaves it in build/testflight-<platform>/build-number.txt,
# which testflight-release.yml gives the repo root's scripts/testflight_friends.py, to hand that
# build to the friends who test.
#
# Wren's uploads (`testflight:ios` in apps/wren/wren-app, `testflight:tvos` in apps/wren/wren-tv)
# run this script too, naming their own folder and Xcode project through APP_DIR and APP_NAME.
set -euo pipefail
source "$(dirname "$0")/apple_team.sh"
cd "${APP_DIR:-$(dirname "$0")/..}"

APP_NAME="${APP_NAME:-Raven}"

PLATFORM="${1:?say which platform: ios or tvos}"
case "$PLATFORM" in
  ios)
    PREBUILD=prebuild:ios
    DESTINATION='generic/platform=iOS'
    ;;
  tvos)
    PREBUILD=prebuild:tvos
    DESTINATION='generic/platform=tvOS'
    ;;
  *)
    echo "Unknown platform '$PLATFORM': ios or tvos." >&2
    exit 1
    ;;
esac

export APP_VARIANT=production
# CI's app setup names the fixture server here, which an uploaded app must never open on.
export EXPO_PUBLIC_RAVEN_BYPASS_ORIGIN=
GITHUB_RUN_NUMBER="$(date -u +%y%m%d%H%M)"
export GITHUB_RUN_NUMBER
OUT="build/testflight-$PLATFORM"
ARCHIVE="$OUT/$APP_NAME.xcarchive"

# The paid team is read off its Apple Distribution or Developer ID certificate; a Personal Team's
# Apple Development one cannot upload.
require_team "No paid team found: set APPLE_TEAM_ID, or install the team's Developer ID or Apple Distribution certificate." \
  "Apple Distribution" "Developer ID Application"

asc_auth

say "Regenerating the $PLATFORM project for team $TEAM (production variant, build $GITHUB_RUN_NUMBER)"
bun run "$PREBUILD"

rm -rf "$OUT"
mkdir -p "$OUT"

say "Archiving"
xcodebuild -workspace "ios/$APP_NAME.xcworkspace" -scheme "$APP_NAME" -configuration Release \
  -destination "$DESTINATION" -archivePath "$ARCHIVE" CODE_SIGNING_ALLOWED=NO archive -quiet

# Inside out, since a bundle's seal covers what it holds. An app or an extension is sealed with the
# entitlements its target names, ios/<target>/<target>.entitlements; without them the export would
# sign an app whose Top Shelf cannot reach the group it shares.
say "Sealing the archive"
APP="$ARCHIVE/Products/Applications/$APP_NAME.app"
find "$APP" -name '*.framework' -prune -exec codesign --force --sign - {} +
find "$APP" -name '*.appex' -prune -print0 | while IFS= read -r -d '' extension; do
  target="$(basename "$extension" .appex)"
  codesign --force --sign - --entitlements "ios/$target/$target.entitlements" "$extension"
done
codesign --force --sign - --entitlements "ios/$APP_NAME/$APP_NAME.entitlements" "$APP"

cat >"$OUT/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>app-store-connect</string>
  <key>destination</key>
  <string>upload</string>
  <key>teamID</key>
  <string>$TEAM</string>
  <key>signingStyle</key>
  <string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key>
  <false/>
  <key>uploadSymbols</key>
  <true/>
</dict>
</plist>
PLIST

say "Uploading to App Store Connect"
xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportPath "$OUT/export" \
  -exportOptionsPlist "$OUT/ExportOptions.plist" \
  -allowProvisioningUpdates ${AUTH[@]+"${AUTH[@]}"}

echo "$GITHUB_RUN_NUMBER" >"$OUT/build-number.txt"

say "Build $GITHUB_RUN_NUMBER is uploaded: it shows in TestFlight once App Store Connect has processed it"
