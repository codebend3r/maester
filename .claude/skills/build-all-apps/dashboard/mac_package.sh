#!/usr/bin/env bash
# Step 6 of /build-all-apps: the signed, notarized, audited Raven for Mac, never installed.
# Run it through run.ts --step mac:package; each "==>" line is a milestone on the dashboard.
set -o pipefail
cd "$(git rev-parse --show-toplevel)" || exit 1
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
export RAVEN_SIGN_IDENTITY="Developer ID Application: Chester Rivas (VF8PR3CHKX)"
export RAVEN_NOTARIZE_PROFILE=raven

echo "==> Preparing the libmpv engine"
bun run mpv:native || exit 1
echo "==> Building, signing and notarizing Raven"
bunx nx run @raven/desktop:make || exit 1
echo "==> Auditing the bundle"
bunx nx run @raven/desktop:audit:bundle || exit 1
A=apps/raven/desktop/out/Raven-darwin-arm64/Raven.app
spctl -a -vvv -t exec "$A" || exit 1
xcrun stapler validate "$A" || exit 1
echo "==> Gatekeeper accepts it; Mac package is built: $(ls -t apps/raven/desktop/out/make/dmg/darwin/arm64/*.dmg | head -1)"
