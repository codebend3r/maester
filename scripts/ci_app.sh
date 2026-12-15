#!/usr/bin/env bash
# The steps every device's local job shares, each run on its own with the job's environment
# through the root script (ci_device.sh's jobs run them in order):
#
#   bun ci:app install         bun install --frozen-lockfile
#   bun ci:app libraries       the libraries the fixture server and the app read
#   bun ci:app fixture         the fixture server on :8490, in the foreground
#   bun ci:app fixture_wait    waits up to three minutes for it to answer
set -euo pipefail
# shellcheck source=scripts/local_ci_app.sh
source "$(dirname "$0")/local_ci_app.sh"

step_install() { install_dependencies; }
step_libraries() { build_libraries; }
step_fixture() { run_fixture; }
step_fixture_wait() { await_fixture; }

USAGE="bun ci:app"
run_steps "$@"
