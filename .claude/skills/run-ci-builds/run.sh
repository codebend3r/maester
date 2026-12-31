#!/usr/bin/env bash
# Runs every app's build, one after another, every Raven app and then every Wren app, and ends
# with a table. It builds and nothing more: no install, no simulator, no end to end run, no deploy.
#
#   bash .claude/skills/run-ci-builds/run.sh                    every build
#   bash .claude/skills/run-ci-builds/run.sh raven:web ci:wren:mac  only these
#
# Every build goes through its Nx cache, so a run with nothing changed since the last restores
# them all. A failed build does not stop the rest. It exits 1 when any failed.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../.." || exit 1

# Every Raven app first, then every Wren app, whatever order they are named in. Within each, the
# quick ones first, so a broken library or web app shows before the native builds.
BUILDS=(
  'raven:web'
  'ci:raven:mac'
  'ci:raven:fire-tv'
  'ci:raven:ios build'
  'ci:raven:tvos build'
  'ci:raven:android-tv build'
  'ci:raven:android build'
  'wren:web'
  'ci:wren:mac'
  'ci:wren:ios build'
  'ci:wren:android build'
  'ci:wren:tv:tvos build'
  'ci:wren:tv:android-tv build'
)

# The command a build runs. `ci:web` builds both products' sites at once, so each product's are
# built by name here. Sparrow's page goes with Wren's, after every Raven app.
command_of() {
  case "$1" in
    raven:web) echo 'bunx nx run-many -t build -p @raven/web @raven/splash' ;;
    wren:web) echo 'bunx nx run-many -t build -p @wren/web @sparrow/web' ;;
    *) echo "bun run $1" ;;
  esac
}

is_known() {
  local build
  for build in "${BUILDS[@]}"; do [ "${build%% *}" = "$1" ] && return 0; done
  return 1
}

for name in "$@"; do
  is_known "$name" || {
    echo "No build named $name. The builds: ${BUILDS[*]%% *}" >&2
    exit 2
  }
done

# The builds take every core, so a Mac runs one checkout's at a time. This joins the line of every
# worktree's runs, which opens the live page and comes back here when its turn has come.
if [ "$(uname)" = Darwin ] && [ -z "${LIVE_PAGES_TURN:-}" ]; then
  exec python3 scripts/live_pages/builds_queue.py "$@"
fi

is_wanted() {
  [ $# -gt 1 ] || return 0
  local build="$1" name
  shift
  for name in "$@"; do [ "$name" = "$build" ] && return 0; done
  return 1
}

# Nx's plain output: each task on a line that says whether it was restored, and a failed one's
# whole output in the log.
export NX_DEFAULT_OUTPUT_STYLE=static

# CI's Android emulator is x86_64 and a Mac's is arm64. The ABI is in the build's cache key, and
# nothing here runs the APK, so it is built for CI's and CI restores it.
export ORG_GRADLE_PROJECT_reactNativeArchitectures=x86_64

LOGS="$(mktemp -d "${TMPDIR:-/tmp}/ci-builds.XXXXXX")"
echo "Logs: $LOGS"
# One line per finished build, which the live page reads: number, name, state, seconds, log, cache.
RESULTS_FILE="$LOGS/results"
: > "$RESULTS_FILE"
echo "$$" > "$LOGS/pid"

# A device's `build` step skips the libraries it bundles, so they are installed and built once.
for step in install libraries; do
  echo "$(date '+%-I:%M %p')  bun ci:app $step"
  bun ci:app "$step" > "$LOGS/$step.log" 2>&1 || {
    tail -n 40 "$LOGS/$step.log"
    echo "bun ci:app $step failed, so nothing was built: $LOGS/$step.log" >&2
    exit 1
  }
done

# Raven for Mac's key holds its video engine's files, so CI restores the app only when both were
# packed with the one engine: the cache's. A Mac without the engine's build tools packs the one it has.
if is_wanted 'ci:raven:mac' "$@"; then
  echo "$(date '+%-I:%M %p')  the video engine"
  DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}" \
    bunx nx run @raven/mpv:build:native > "$LOGS/engine.log" 2>&1 || {
    tail -n 25 "$LOGS/engine.log"
    echo "The video engine did not build, so CI will not restore Raven for Mac: $LOGS/engine.log" >&2
  }
fi

# hit when Nx restored every task of the build, miss when it ran one. `stage:mpv` is left out:
# it copies the video engine for Raven for Mac and is never cached.
cache_of() {
  sed $'s/\x1b\\[[0-9;]*m//g' "$1" | awk '
    /^> nx run / && !/stage:mpv/ { tasks++; if (/\[.*cache.*\]/) restored++ }
    END { print !tasks ? "-" : (restored == tasks ? "hit" : "miss") }'
}

rows=()
failed=0
for build in "${BUILDS[@]}"; do
  name="${build%% *}"
  is_wanted "$name" "$@" || continue
  log="$LOGS/${name//:/-}.log"
  echo "$(date '+%-I:%M %p')  $build"
  command="$(command_of "$build")"
  started=$SECONDS
  # Unquoted on purpose: each word of the command is an argument of its own.
  # shellcheck disable=SC2086
  if $command > "$log" 2>&1; then
    result=built state=passed
  else
    result=FAILED state=failed
    failed=1
    tail -n 25 "$log"
  fi
  took=$((SECONDS - started)) cache="$(cache_of "$log")"
  row="$(printf '%-30s %-7s %-5s %3dm %02ds  %s' "$build" "$result" "$cache" $((took / 60)) $((took % 60)) "$log")"
  echo "           $row"
  rows+=("$row")
  echo "${#rows[@]}|$name|$state|$took|$log|$cache" >> "$RESULTS_FILE"
done

printf '\n%-30s %-7s %-5s %8s  %s\n' Build Result Cache Time Log
printf '%s\n' "${rows[@]}"
exit "$failed"
