#!/usr/bin/env bash
# Runs every end to end suite CI has on this machine, and says which passed. Unlike a chain that
# stops at the first failure, it runs them all, tries a failed suite once more (a pass then is
# called flaky), keeps each suite's whole output in a log of its own, and ends with a table. Each
# suite is the root script its CI job's local twin is, so a failure here is debugged with that
# script and its skill. Every suite closes what it opened, pass or fail: the simulators it booted,
# the emulators it started, and Simulator, DeviceHub, Xcode or Android Studio if it launched them.
# A Mac runs every suite but 12, which Windows runs alone.
#
#   bun run e2e                     every suite this system can run, one after another
#   bun run e2e --parallel          the same in lanes: web and Mac first, then Apple beside Android
#   bun run e2e --list              the suites in order, with their lanes, and nothing run
#   bun run e2e --only 4,5          those suites alone, by number
#   bun run e2e --from 10           from that suite on
#   bun run e2e --no-retry          a failure is a failure, with no second try
#
# Every suite is an Nx task, so one that already passed on exactly what is checked out replays in
# seconds, its simulator or emulator never booted. A failure is never cached.
set -uo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

# Number, the system it runs on, its lane, its name, and the root script that runs it, in the
# order run: maester.tv always first, then every Raven suite, then every Wren suite. A build comes
# before the suites that reuse it, the iPhone's before the iPad's and each device's flows before
# its player's. A lane's suites always run in this order.
SUITES='1|mac|web|maester.tv|splash:e2e
2|mac|web|Raven web|web:e2e
3|mac|web|Raven for Mac|ci:desktop:e2e
4|mac|apple|Raven on iPhone|ci:raven:ios
5|mac|apple|Raven on iPad|ci:raven:ipad
6|mac|apple|Raven player on iPad|ci:raven:ipad:player
7|mac|apple|Raven on Apple TV|ci:raven:tvos
8|mac|android|Raven on Android TV|ci:raven:android-tv
9|mac|android|Raven player on Android TV|ci:raven:android-tv:player
10|mac|android|Raven on Android phones|ci:raven:android
11|mac|android|Raven player on Android phones|ci:raven:android:player
12|windows|windows|Raven for Windows|desktop:e2e:windows
13|mac|web|Wren web|wren:web:e2e
14|mac|web|Wren for Mac|wren:desktop:e2e
15|mac|apple|Wren on iPhone|ci:wren:ios
16|mac|apple|Wren on iPad|ci:wren:ipad
17|mac|apple|Wren on Apple TV|ci:wren:tv:tvos
18|mac|android|Wren on Android phones|ci:wren:android
19|mac|android|Wren on Android TV|ci:wren:tv:android-tv'

# The lanes --parallel runs. The web lane goes first and alone: its Playwright suites build the
# libraries a change outdated, and a build starts by deleting its dist. The device lanes then run
# side by side on those libraries, which `prepare_lanes` installs and builds once and tells the
# device jobs not to touch (RAVEN_E2E_PREPARED), beside one fixture server both lanes share.
SERIAL_LANES='web windows'
PARALLEL_LANES='apple android'

# The ports the desktop apps' web hosts take, fixed in each app; a running app fails its suite.
RAVEN_HOST_PORT=47484
WREN_HOST_PORT=47485

# The device apps' fixture server, which every device job reads (`scripts/local_ci_app.sh`).
FIXTURE_PORT=8490

usage() {
  echo 'Usage: bun run e2e [--parallel] [--list] [--only N,N] [--from N] [--no-retry]' >&2
  exit 2
}

case "$(uname -s)" in
  Darwin) SYSTEM=mac ;;
  MINGW* | MSYS* | CYGWIN*) SYSTEM=windows ;;
  *) SYSTEM=other ;;
esac

IS_LIST=false
IS_PARALLEL=false
ONLY=''
FROM=1
TRIES=2
while [ $# -gt 0 ]; do
  case "$1" in
    --list) IS_LIST=true ;;
    --parallel) IS_PARALLEL=true ;;
    --only) ONLY=",${2:-},"; shift ;;
    --from) FROM="${2:-}"; shift ;;
    --no-retry) TRIES=1 ;;
    *) usage ;;
  esac
  shift
done
case "$FROM" in '' | *[!0-9]*) usage ;; esac

# Whether a suite is one this run takes: on this system, and picked by --only or --from.
is_picked() {
  local number="$1" system="$2"
  [ "$system" = "$SYSTEM" ] || return 1
  if [ -n "$ONLY" ]; then
    case "$ONLY" in *",$number,"*) return 0 ;; *) return 1 ;; esac
  fi
  [ "$number" -ge "$FROM" ]
}

if [ "$IS_LIST" = true ]; then
  printf '%-3s %-31s %-27s %-8s %s\n' '#' 'Suite' 'Root script' 'Lane' 'Here'
  while IFS='|' read -r number system lane name script; do
    here='not picked'
    [ "$system" = "$SYSTEM" ] || here="no, $system only"
    is_picked "$number" "$system" && here='yes'
    printf '%-3s %-31s %-27s %-8s %s\n' "$number" "$name" "$script" "$lane" "$here"
  done <<< "$SUITES"
  exit 0
fi

# Whether something listens on a loopback port, without lsof, which can hang on this Mac.
is_listening() { (exec 3<> "/dev/tcp/127.0.0.1/$1") 2> /dev/null; }

picked_count=0
while IFS='|' read -r number system _ _ _; do
  is_picked "$number" "$system" && picked_count=$((picked_count + 1))
done <<< "$SUITES"
if [ "$picked_count" -eq 0 ]; then
  echo "No suite to run here: suite 12 needs Windows and the others macOS." >&2
  exit 2
fi

# Raven.app and Wren.app hold the web host ports their suites launch on.
if [ "$SYSTEM" = mac ]; then
  for pair in "3:$RAVEN_HOST_PORT:Raven" "14:$WREN_HOST_PORT:Wren"; do
    IFS=':' read -r number port app <<< "$pair"
    if is_picked "$number" mac && is_listening "$port"; then
      echo "Something listens on $port, most likely $app.app: quit it first, since suite $number launches $app there." >&2
      exit 1
    fi
  done
fi

LOGS="${TMPDIR:-/tmp}/maester-e2e-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$LOGS"
# One line per finished suite, appended by every lane, read back for the table.
RESULTS_FILE="$LOGS/results"
: > "$RESULTS_FILE"
echo "Each suite's output goes to $LOGS"

# What a suite may leave open, by lane, so each suite closes what it opened and nothing else: a
# lane running beside another never closes that lane's simulator or emulator. Each kind is a
# command that lists what is open now, one item a line, and one that closes an item.
APPLE_APPS='Simulator DeviceHub Xcode'
ANDROID_APPS='Android Studio'
ADB="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"

open_simulators() { xcrun simctl list devices booted 2> /dev/null | grep -oE '[0-9A-F-]{36}'; }
close_simulator() { xcrun simctl shutdown "$1" > /dev/null 2>&1; }

open_emulators() { [ -x "$ADB" ] && "$ADB" devices 2> /dev/null | awk '/^emulator-/ { print $1 }'; }

# Closes an emulator and waits until it is gone, both from adb and as a process. One still shutting
# down would be listed as open before the next suite, whose own emulator takes the same serial and
# would then never be closed. One that has not gone in a minute is killed.
EMULATOR_CLOSE_SECONDS=60
close_emulator() {
  local serial="$1" avd waited=0
  avd="$("$ADB" -s "$serial" emu avd name 2> /dev/null < /dev/null | head -n 1 | tr -d '\r')"
  "$ADB" -s "$serial" emu kill > /dev/null 2>&1 < /dev/null
  while is_emulator_open "$serial" "$avd"; do
    if [ "$waited" -ge "$EMULATOR_CLOSE_SECONDS" ]; then
      [ -z "$avd" ] || pkill -9 -f -- "-avd $avd "
      return
    fi
    sleep 1
    waited=$((waited + 1))
  done
}
is_emulator_open() {
  grep -qxF "$1" < <(open_emulators) && return 0
  [ -n "$2" ] && pgrep -f -- "-avd $2 " > /dev/null
}

# The apps of a list (one name a line) that are running, asked without launching any.
open_apps_of() {
  while IFS= read -r app; do
    [ -n "$app" ] || continue
    [ "$(osascript -e "application \"$app\" is running" 2> /dev/null)" = true ] && echo "$app"
  done
}
open_apple_apps() { tr ' ' '\n' <<< "$APPLE_APPS" | open_apps_of; }
open_android_apps() { printf '%s\n' "$ANDROID_APPS" | open_apps_of; }
close_app() { osascript -e "quit app \"$1\"" > /dev/null 2>&1; }

# The kinds each lane cleans up, as `<lister>:<closer>` pairs.
cleanup_kinds_of() {
  case "$1" in
    apple) echo 'open_simulators:close_simulator open_apple_apps:close_app' ;;
    android) echo 'open_emulators:close_emulator open_android_apps:close_app' ;;
    *) echo '' ;;
  esac
}

# snapshot_open <lane> <file>: what the lane's kinds have open now, `<lister>|<item>` a line.
snapshot_open() {
  local lane="$1" file="$2" pair lister
  : > "$file"
  for pair in $(cleanup_kinds_of "$lane"); do
    lister="${pair%%:*}"
    "$lister" | sed "s/^/$lister|/" >> "$file"
  done
}

# close_opened <lane> <before file> <log>: closes what the lane's kinds opened since the snapshot.
close_opened() {
  local lane="$1" before="$2" log="$3" pair lister closer item
  for pair in $(cleanup_kinds_of "$lane"); do
    lister="${pair%%:*}"
    closer="${pair#*:}"
    while IFS= read -r item; do
      [ -n "$item" ] || continue
      grep -qxF "$lister|$item" "$before" && continue
      echo "Closing $item, which the suite opened" | tee -a "$log"
      "$closer" "$item"
    done < <("$lister")
  done
}

# run_suite <number> <name> <script> <echo|quiet>: runs a suite with its retry and records its
# result. A lane running beside another keeps its output to the log alone (quiet), so the two
# never interleave on the screen, and says only when each suite starts and ends.
run_suite() {
  local number="$1" name="$2" script="$3" output="$4" lane="$5"
  local log result=failed started=$SECONDS try=1 before
  log="$LOGS/$(printf '%02d' "$number")-${script//:/-}.log"
  before="$LOGS/$(printf '%02d' "$number")-open-before"
  snapshot_open "$lane" "$before"
  [ "$output" = quiet ] && echo "$number. $name started, logging to $log"
  while [ "$try" -le "$TRIES" ]; do
    printf '\n=== %s. %s (bun run %s), try %s ===\n' "$number" "$name" "$script" "$try" >> "$log"
    [ "$output" = echo ] && printf '\n=== %s. %s (bun run %s), try %s ===\n' "$number" "$name" "$script" "$try"
    # stdin from /dev/null, so no suite reads the rest of a loop's list.
    local status
    if [ "$output" = echo ]; then
      bun run "$script" < /dev/null 2>&1 | tee -a "$log"
      status=${PIPESTATUS[0]}
    else
      bun run "$script" < /dev/null >> "$log" 2>&1
      status=$?
    fi
    if [ "$status" -eq 0 ]; then
      result=passed
      [ "$try" -gt 1 ] && result=flaky
      break
    fi
    try=$((try + 1))
    # A second try starts on a device of its own, since the first may have left this one broken.
    [ "$try" -gt "$TRIES" ] || close_opened "$lane" "$before" "$log" > /dev/null
  done
  # Pass or fail, whatever the suite opened is closed before the next one starts.
  close_opened "$lane" "$before" "$log" > /dev/null
  local minutes=$(((SECONDS - started + 59) / 60))
  [ "$output" = quiet ] && echo "$number. $name $result in $minutes min"
  printf '%s|%s|%s|%s|%s\n' "$number" "$name" "$result" "$minutes" "$log" >> "$RESULTS_FILE"
}

# run_lane <lane> <echo|quiet>: the lane's picked suites, in order.
run_lane() {
  local wanted="$1" output="$2"
  while IFS='|' read -r number system lane name script; do
    [ "$lane" = "$wanted" ] || continue
    is_picked "$number" "$system" || continue
    run_suite "$number" "$name" "$script" "$output" "$lane"
  done <<< "$SUITES"
}

# Whether any suite of the given lanes is picked.
has_picked_in() {
  local lanes=" $1 "
  while IFS='|' read -r number system lane _ _; do
    case "$lanes" in *" $lane "*) is_picked "$number" "$system" && return 0 ;; esac
  done <<< "$SUITES"
  return 1
}

fixture_pid=''
stop_fixture() {
  [ -n "$fixture_pid" ] || return 0
  kill "$fixture_pid" 2> /dev/null
  pkill -f 'src/e2e/fixtureServer.ts' 2> /dev/null
  fixture_pid=''
}
trap stop_fixture EXIT

# prepare_lanes: what every device job would do first, done once so the lanes never do it at the
# same time: the install, the libraries, and the fixture server they share, up until it answers.
prepare_lanes() {
  echo
  echo '=== Preparing the device lanes: install, libraries, fixture server ==='
  bun install --frozen-lockfile < /dev/null || return 1
  bun ci:app libraries < /dev/null || return 1
  if ! is_listening "$FIXTURE_PORT"; then
    bun ci:app fixture < /dev/null > "$LOGS/fixture.log" 2>&1 &
    fixture_pid=$!
    echo "The fixture server runs in the background, logging to $LOGS/fixture.log"
  fi
  bun ci:app fixture_wait < /dev/null
}

if [ "$IS_PARALLEL" = true ]; then
  for lane in $SERIAL_LANES; do
    run_lane "$lane" echo
  done
  if has_picked_in "$PARALLEL_LANES"; then
    if prepare_lanes; then
      export RAVEN_E2E_PREPARED=1
      lane_pids=()
      for lane in $PARALLEL_LANES; do
        run_lane "$lane" quiet &
        lane_pids+=("$!")
      done
      wait "${lane_pids[@]}"
    else
      echo 'Preparing the device lanes failed, so none of their suites ran.' >&2
      while IFS='|' read -r number system lane name _; do
        case " $PARALLEL_LANES " in *" $lane "*) ;; *) continue ;; esac
        is_picked "$number" "$system" || continue
        printf '%s|%s|failed|0|%s\n' "$number" "$name" "$LOGS/fixture.log" >> "$RESULTS_FILE"
      done <<< "$SUITES"
    fi
    stop_fixture
  fi
else
  while IFS='|' read -r number system lane name script; do
    is_picked "$number" "$system" || continue
    run_suite "$number" "$name" "$script" echo "$lane"
  done <<< "$SUITES"
fi

printf '\n%-3s %-31s %-7s %5s  %s\n' '#' 'Suite' 'Result' 'Min' 'Log'
sort -t '|' -k1,1n "$RESULTS_FILE" | while IFS='|' read -r number name result minutes log; do
  [ -n "$number" ] || continue
  printf '%-3s %-31s %-7s %5s  %s\n' "$number" "$name" "$result" "$minutes" "$log"
done

failed=$(grep -c '|failed|' "$RESULTS_FILE")
if [ "$failed" -gt 0 ]; then
  echo "$failed suite(s) failed. Run one again with its root script, as the log's first line names it." >&2
  exit 1
fi
echo 'Every suite passed.'
