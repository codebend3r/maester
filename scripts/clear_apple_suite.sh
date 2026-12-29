#!/usr/bin/env bash
# Clears what one Apple end to end suite leaves on a CI Mac before the next starts there: the
# fixture server, every booted simulator, and the logs and builds in the runner's temporary folder.
# Only for a CI runner (raven-app-e2e): it stops every simulator the Mac has booted.
set -euo pipefail

: "${RUNNER_TEMP:?Runs on a CI runner alone}"
FIXTURE_PORT=8490

fixture_pids() { lsof -tiTCP:"$FIXTURE_PORT" -sTCP:LISTEN || true; }

# stop_fixture <signal>: sends it to the server, then waits up to 15 seconds for the port.
stop_fixture() {
  pkill "-$1" -f 'src/e2e/fixtureServer.ts' || true
  for _ in $(seq 1 15); do
    [ -n "$(fixture_pids)" ] || return 0
    sleep 1
  done
  return 1
}

stop_fixture TERM || stop_fixture KILL || {
  echo "Something still listens on $FIXTURE_PORT: $(fixture_pids)" >&2
  exit 1
}

xcrun simctl shutdown all
rm -rf "$HOME/.maestro/tests" \
  "$RUNNER_TEMP/fixture.log" "$RUNNER_TEMP/simulator.log" "$RUNNER_TEMP/e2e-first.log" \
  "$RUNNER_TEMP/simulator-app.zip" "$RUNNER_TEMP/remote-test-project.tgz"
