#!/usr/bin/env bash
# Runs a device's flows on a CI Mac, on the build it was given, and once more when Maestro itself
# died under them: its XCTest server on a screenshot timeout (upstream #3538), or its driver, which a
# busy Mac can fail to start even in the five minutes it is given. Any other failure is the commit's.
#
#   CI_SCRIPT=ci:raven:ios bash scripts/mac_flows.sh
set -euo pipefail

first="$(mktemp)"
if bun "${CI_SCRIPT:?The root script of the device}" flows 2>&1 | tee "$first"; then
  exit 0
fi
if grep -R -F -q 'Failed to get screenshot: Timed out while requesting screenshot.' "$HOME/.maestro/tests" 2> /dev/null; then
  echo "Maestro's screenshot service timed out; shutting the simulator down and trying once more"
elif grep -F -q 'iOS driver not ready in time' "$first"; then
  echo "Maestro's iOS driver did not start in time; shutting the simulator down and trying once more"
else
  exit 1
fi
xcrun simctl shutdown all
bun "$CI_SCRIPT" flows
