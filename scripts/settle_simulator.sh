#!/usr/bin/env bash
# Waits for a freshly booted simulator to finish its first-boot work. `simctl bootstatus` returns
# while the simulator's own daemons still take every core they are given, for two to four minutes on
# an 8 core Mac, and on a CI runner that has stalled the whole simulator for up to 86 s under the
# first flow, long enough for Maestro's driver to give up on a screen the app had drawn.
#
# It has settled once its processes together use less than QUIET_PERCENT of one core for
# QUIET_SAMPLES samples in a row. After MAX_SAMPLES it warns and goes on, so a simulator that never
# settles is tested as it is rather than failing the job. Each sample prints what used the most.
#
# Usage: settle_simulator.sh <device id>
set -euo pipefail

DEVICE="${1:?usage: settle_simulator.sh <device id>}"
QUIET_PERCENT="${QUIET_PERCENT:-50}"
QUIET_SAMPLES="${QUIET_SAMPLES:-4}"
MAX_SAMPLES="${MAX_SAMPLES:-60}"
SAMPLE_SECONDS="${SAMPLE_SECONDS:-5}"

launchd="$(pgrep -f "launchd_sim.*$DEVICE" | head -n 1 || true)"
if [ -z "$launchd" ]; then
  echo "::error::No booted simulator $DEVICE"
  exit 1
fi

# Prints the simulator's CPU use in percent of one core, then its busiest process.
sample() {
  ps -axo ppid=,%cpu=,comm= | awk -v parent="$launchd" '
    $1 == parent {
      total += $2
      if ($2 >= most) { most = $2; busiest = $0; sub(/.*\//, "", busiest) }
    }
    END { printf "%d %s %d%%\n", total, busiest, most }'
}

quiet=0
for ((taken = 1; taken <= MAX_SAMPLES; taken++)); do
  read -r total busiest <<< "$(sample)"
  echo "$(date -u +%T) simulator at ${total}% of a core, most of it ${busiest}"
  if [ "$total" -lt "$QUIET_PERCENT" ]; then quiet=$((quiet + 1)); else quiet=0; fi
  if [ "$quiet" -ge "$QUIET_SAMPLES" ]; then
    echo "The simulator has settled."
    exit 0
  fi
  sleep "$SAMPLE_SECONDS"
done
echo "::warning::The simulator was still busy after $MAX_SAMPLES samples; its flows start anyway"
