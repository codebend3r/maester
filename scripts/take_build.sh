#!/usr/bin/env bash
# Puts the build a pull request made back where the build left it, so a suite on a CI Mac compiles no
# app. It fails when there is none, and nothing builds one instead.
#
#   bash scripts/take_build.sh device      the app of the device CI_SCRIPT names
#   bash scripts/take_build.sh raven-mac   Raven's engine for the Mac
#
# CI_BUILD_SHA names the commit it is of. A GitHub Mac has a token, and downloads it from the run
# CI_BUILD_RUN names. Codemagic's has none, so scripts/macs.py left it a copy in the Nx remote
# cache, under CI_BUILD_COPY.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -z "${CI_BUILD_SHA:-}" ]; then
  echo "No build to test: a suite runs on a pull request's, which its GitHub job names." >&2
  exit 1
fi
WORK="$(mktemp -d)"

# take <artifact>: its files, into a folder of its name.
take() {
  mkdir -p "$WORK/$1"
  if [ -n "${GH_TOKEN:-}" ]; then
    gh run download "${CI_BUILD_RUN:?}" --repo "${GITHUB_REPOSITORY:?}" \
      --name "$1-$CI_BUILD_SHA" --dir "$WORK/$1"
    return
  fi
  curl --fail --silent --show-error --retry 5 --retry-all-errors \
    --header "Authorization: Bearer ${NX_CACHE_TOKEN:?}" --output "$WORK/$1.tar" \
    "${NX_CACHE_URL:?}/v1/cache/${CI_BUILD_COPY:?}-$1"
  tar -xf "$WORK/$1.tar" -C "$WORK/$1"
}

case "${1:-}" in
  device)
    eval "$(python3 scripts/ci_devices.py build-env "${CI_SCRIPT:?}")"
    take "$APP_ARTIFACT"
    products="$APP_PROJECT/$(dirname "$APP_BUNDLE")"
    mkdir -p "$products"
    # The zip keeps the execute bits.
    ditto -x -k "$WORK/$APP_ARTIFACT/simulator-app.zip" "$products"
    if [ "${APP_TEST_PROJECT:-}" = true ]; then
      take "$APP_ARTIFACT-test-project"
      tar -xzf "$WORK/$APP_ARTIFACT-test-project/remote-test-project.tgz" -C "$APP_PROJECT"
    fi
    ;;
  raven-mac)
    take raven-native-handoff
    tar -xf "$WORK/raven-native-handoff/raven-native-handoff.tar"
    ;;
  *)
    echo "Usage: take_build.sh device | raven-mac" >&2
    exit 2
    ;;
esac
echo "Took the build of $CI_BUILD_SHA."
