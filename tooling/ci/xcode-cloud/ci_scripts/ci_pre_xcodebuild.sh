#!/usr/bin/env bash
# Runs one Apple end to end suite on an Xcode Cloud Mac, before the build of the empty framework
# beside it. The branch it builds says which: `xcode-cloud/<job>/<run>`, the job's id in e2e-tests.yml
# (`e2e-ipad-player`), which scripts/xcode_cloud.py starts a build of. Any other branch only prints
# what the Mac has. A suite that fails fails the build, since Xcode Cloud stops at a script that does.
#
# It is one script because Xcode Cloud keeps nothing a script exports for the next one, and a Build
# action because a Test action runs its tests on another Mac, which has only this folder.
#
# Reads NX_CACHE_URL and NX_CACHE_TOKEN from the workflow's environment (README.md). Without them
# the app is compiled here, which may not leave the suite enough of a build's 120 minutes.
set -euo pipefail

# Its own folder is the scripts'; the checkout is four above it.
cd "$(dirname "${BASH_SOURCE[0]}")/../../../.."

section() { printf '\n=== %s (%s) ===\n' "$1" "$(date -u +%T)"; }

section 'This Mac'
sw_vers
uname -m
sysctl -n machdep.cpu.brand_string hw.ncpu hw.memsize
df -h .
xcodebuild -version
xcrun simctl list runtimes
python3 --version
command -v brew && brew --prefix
# Maestro needs none, Electron does: whether a script here may open a window.
launchctl managername

branch="${CI_BRANCH:-}"
if [[ "$branch" != xcode-cloud/e2e-*/* ]]; then
  echo "The branch '$branch' names no suite, so nothing runs."
  exit 0
fi
job="${branch#xcode-cloud/e2e-}"
# Fails on a job that is no device's, before anything is installed. Read with jq, since the Python
# macOS comes with is too old for ci_devices.py.
suite="$(jq -er --arg device "${job%%/*}" '.[$device].script' tooling/ci/devices.json)"

# Only the version each of these files already pins.
bun_version="$(sed -n 's/.*"packageManager": "bun@\([^"]*\)".*/\1/p' package.json)"
node_major="$(sed -n 's/^  APP_NODE_VERSION: \([0-9]*\).*/\1/p' .github/workflows/e2e-tests.yml)"
maestro_action=.github/actions/raven-maestro/action.yml
maestro_version="$(sed -n 's/.*MAESTRO_VERSION: //p' "$maestro_action")"
maestro_sha="$(sed -n 's/.*MAESTRO_SHA256: //p' "$maestro_action")"

section 'Tools'
export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1 HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK=1
fetch() { curl -fsSL --connect-timeout 30 --retry 5 --retry-delay 10 --retry-all-errors "$@"; }
tools="$(mktemp -d)"
brew install "node@$node_major" openjdk python3
fetch -o "$tools/bun.sh" https://bun.sh/install
BUN_INSTALL="$tools/bun" bash "$tools/bun.sh" "bun-v$bun_version"
fetch -o "$tools/maestro.zip" "https://github.com/mobile-dev-inc/maestro/releases/download/cli-$maestro_version/maestro.zip"
echo "$maestro_sha  $tools/maestro.zip" | shasum -a 256 -c -
unzip -q "$tools/maestro.zip" -d "$tools"

JAVA_HOME="$(brew --prefix openjdk)/libexec/openjdk.jdk/Contents/Home"
DEVELOPER_DIR="${DEVELOPER_DIR:-$(xcode-select -p)}"
PATH="$tools/bun/bin:$tools/maestro/bin:$(brew --prefix "node@$node_major")/bin:$(brew --prefix)/bin:$PATH"
export JAVA_HOME DEVELOPER_DIR PATH
# These Macs reach the internet through a proxy, which has no way to this Mac's fixture server.
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost

# As the nx-remote-cache action does: Nx fails outright on a cache that does not answer.
section 'Nx remote cache'
status=000
if [ -n "${NX_CACHE_URL:-}" ] && [ -n "${NX_CACHE_TOKEN:-}" ]; then
  status="$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 5 \
    --header "Authorization: Bearer $NX_CACHE_TOKEN" "$NX_CACHE_URL/v1/cache/probe")" || status=000
fi
if [ "$status" = 404 ] || [ "$status" = 200 ]; then
  export NX_SELF_HOSTED_REMOTE_CACHE_SERVER="$NX_CACHE_URL"
  export NX_SELF_HOSTED_REMOTE_CACHE_ACCESS_TOKEN="$NX_CACHE_TOKEN"
  echo 'Nx reads and fills the remote cache.'
else
  echo "The remote cache answered $status, so the app is compiled here."
fi

section 'Install and libraries'
bun install --frozen-lockfile
bun "$suite" tools
bun ci:app libraries

section 'The app'
bun "$suite" build
bun "$suite" pods

section 'Simulator'
bun "$suite" simulator
bash scripts/settle_simulator.sh "$(xcrun simctl list -j devices booted | jq -r '[.devices[][].udid][0]')"

# Xcode Cloud keeps no file a script makes, so what explains a failure goes to its log.
section 'Flows'
if ! CI_SCRIPT="$suite" TMPDIR=/tmp bash scripts/mac_flows.sh; then
  section 'The fixture server, after a failure'
  tail -n 200 /tmp/raven-fixture.log || true
  exit 1
fi
section 'Passed'
