#!/usr/bin/env bash
# Sets a Codemagic Mac up to sign and notarize a release: imports the Developer ID Application
# certificate into a throwaway keychain, stores the App Store Connect API key as a notarytool
# profile, and sets RAVEN_SIGN_IDENTITY and RAVEN_NOTARIZE_PROFILE for the later steps, which the
# desktop apps' forge.config.ts read.
#
# It reads the variable group mac-signing, which scripts/codemagic.py asks for on a release alone.
# Without it a release would go out signed ad hoc, which Gatekeeper refuses, so it fails instead.
set -euo pipefail

: "${CM_ENV:?Runs on a Codemagic Mac alone}"
: "${RAVEN_DEVELOPER_ID_P12:?The Developer ID certificate and its key, a base64 .p12}"
: "${RAVEN_DEVELOPER_ID_P12_PASSWORD:?The password of the .p12}"
: "${RAVEN_NOTARY_KEY:?The App Store Connect API key, the text of the .p8}"
: "${RAVEN_NOTARY_KEY_ID:?The id of the API key}"
: "${RAVEN_NOTARY_ISSUER_ID:?The issuer of the API key}"

folder="$(mktemp -d "$HOME/signing.XXXXXX")"
trap 'rm -f "$folder/developer-id.p12" "$folder/notary-key.p8"' EXIT
umask 077
keychain="$folder/raven-signing.keychain-db"
keychain_password="$(openssl rand -hex 24)"
security create-keychain -p "$keychain_password" "$keychain"
security set-keychain-settings -lut 21600 "$keychain"
security unlock-keychain -p "$keychain_password" "$keychain"
base64 --decode <<< "$RAVEN_DEVELOPER_ID_P12" > "$folder/developer-id.p12"
security import "$folder/developer-id.p12" -k "$keychain" \
  -P "$RAVEN_DEVELOPER_ID_P12_PASSWORD" -T /usr/bin/codesign
security set-key-partition-list -S apple-tool:,apple:,codesign: -s \
  -k "$keychain_password" "$keychain" > /dev/null
# osx-sign finds the identity, and notarytool the profile, through the search list.
security list-keychains -d user -s "$keychain"
security default-keychain -d user -s "$keychain"
identity="$(security find-identity -v -p codesigning "$keychain" |
  sed -n 's/.*"\(Developer ID Application: .*\)"$/\1/p' | head -n 1)"
if [ -z "$identity" ]; then
  echo "RAVEN_DEVELOPER_ID_P12 holds no Developer ID Application identity." >&2
  exit 1
fi
printf '%s\n' "$RAVEN_NOTARY_KEY" > "$folder/notary-key.p8"
xcrun notarytool store-credentials raven-notary --key "$folder/notary-key.p8" \
  --key-id "$RAVEN_NOTARY_KEY_ID" --issuer "$RAVEN_NOTARY_ISSUER_ID" --keychain "$keychain"
{
  echo "RAVEN_SIGN_IDENTITY=$identity"
  echo "RAVEN_NOTARIZE_PROFILE=raven-notary"
} >> "$CM_ENV"
