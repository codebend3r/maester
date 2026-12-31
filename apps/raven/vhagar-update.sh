#!/usr/bin/env bash
# Deploys raven's newest image on Vhagar without stopping anything that plays.
# It lives beside the compose file in /volume1/docker/raven as update.sh, with
# vhagar-proxy.conf beside it as proxy.conf, and DSM's Task Scheduler runs it
# as root every five minutes.
#
# The main smoke test publishes ghcr.io/codebend3r/raven:latest (and the
# build's version and commit tags) on every merge. This pulls it, and when
# the pulled image is not the one the live slot runs on:
#
#   1. copies the index aside while raven runs (sqlite3's online backup),
#   2. starts the new image in the slot that is not live, blue or green,
#      and waits for it to answer its health check; one that never does is
#      stopped again and the live slot carries on, so a bad build costs nothing,
#   3. points the front proxy at it (live.conf) and reloads nginx, whose old
#      workers finish what they carry while new ones send new work to the
#      new slot, so no request is refused or cut,
#   4. asks the old slot to drain (data/draining/<slot>): it ends its event
#      streams, whose clients reconnect to the new slot, and stops its own
#      background work, while the proxy still sends it every request that
#      carries one of its tickets or HLS sessions, so a film or a song that
#      started on it plays on,
#   5. stops the old slot once nothing has reached it for DRAIN_QUIET_CHECKS
#      checks in a row, or after DRAIN_MAX_SECONDS, an account pass's life.
#
# When data/raven.db is a link to a drive of the index's own (docs/vhagar.md,
# "The index on its own drive"), every run first mounts that drive if a reboot
# left it out, and copies the index to timed-backups/ once the last copy is six
# hours old, whether or not a drain is under way.
#
# Most runs pull nothing and exit. The first run on a box that still runs the
# single `raven` container moves it to the pair; that once, the port changes
# hands between the old container and the proxy, a second's gap.
#
#   bash /volume1/docker/raven/update.sh    # by hand, as root
#
# What it did goes to update.log beside it.
set -euo pipefail

cd "$(dirname "$0")"
DOCKER=/usr/local/bin/docker
SQLITE=/usr/bin/sqlite3
KEEP_BACKUPS=5
PROXY_SERVICE=proxy
PROXY_CONTAINER=raven-proxy
LEGACY_CONTAINER=raven
LIVE_FILE=live.conf
DRAIN_DIR=data/draining
# raven's user and group, the compose file's `user:`.
OWNER=1026:100
HEALTH_WAIT_SECONDS=600
DRAIN_CHECK_SECONDS=30
# 30 checks, 30 seconds apart: a quarter of an hour with nothing reaching it.
DRAIN_QUIET_CHECKS=30
DRAIN_MAX_SECONDS=43200

INDEX=data/raven.db
# Where the index's own drive is mounted, here and in both slots, and the drive's label.
INDEX_DRIVE=/mnt/raven-db
INDEX_LABEL=raven-db
TIMED_BACKUPS=timed-backups
# Six hours, less the five minutes between runs.
TIMED_BACKUP_AGE_MINUTES=355
TIMED_BACKUP_TIMEOUT_SECONDS=900
# Four a day for a week.
KEEP_TIMED_BACKUPS=28

# Keep the log short: a day of failed runs would otherwise pile up. Written in
# place, never moved over, since a run that drains a slot holds it open.
if [ -f update.log ]; then
  tail -n 500 update.log > update.log.tmp
  cat update.log.tmp > update.log
  rm -f update.log.tmp
fi
exec >> update.log 2>&1
log() { echo "$(date '+%F %T') $*"; }
trap 'log "✗ update failed on line $LINENO"' ERR

# Removes all but the newest of the backups it reads, whose names sort by time.
keep_newest() { sort | head -n "-$1" | xargs -r rm -rf; }

# Mounts the index's drive. The folder under it can hold nothing (`chattr +i`), so
# while the drive is missing Raven fails to start, and never starts an empty index.
mount_index_drive() {
  if grep -q " $INDEX_DRIVE " /proc/mounts; then return 0; fi
  mkdir -p "$INDEX_DRIVE"
  /usr/bin/chattr +i "$INDEX_DRIVE"
  local device
  if ! device="$(/usr/sbin/blkid -L "$INDEX_LABEL")" ||
    ! mount -t ext4 -o noatime "$device" "$INDEX_DRIVE"; then
    log "✗ the drive labelled $INDEX_LABEL is missing or does not mount, so Raven has no index: see docs/vhagar.md"
    exit 1
  fi
  log "  mounted the index's drive, $device"
}

# Copies the index from its one drive to the NAS's RAID, when the last copy is old
# enough. A subshell, so its lock goes as it ends.
back_up_index() (
  # sqlite3 would make an empty index, owned by root, and copy that.
  if [ ! -f "$INDEX" ]; then
    log "✗ $INDEX_DRIVE holds no index to copy: see docs/vhagar.md"
    exit 1
  fi
  exec 8>/tmp/raven-backup.lock
  flock -n 8 || exit 0
  mkdir -p "$TIMED_BACKUPS"
  if [ -n "$(find "$TIMED_BACKUPS" -name 'raven-*.db' -mmin "-$TIMED_BACKUP_AGE_MINUTES")" ]; then
    exit 0
  fi
  # Whatever a copy cut short left behind goes first.
  partial="$TIMED_BACKUPS/partial.db"
  rm -f "$partial" "$partial-journal"
  if ! timeout "$TIMED_BACKUP_TIMEOUT_SECONDS" nice -n 19 "$SQLITE" "$INDEX" ".backup '$partial'" ||
    ! mv "$partial" "$TIMED_BACKUPS/raven-$(date '+%Y%m%d-%H%M%S').db"; then
    log "✗ could not copy the index to $TIMED_BACKUPS"
    exit 1
  fi
  find "$TIMED_BACKUPS" -name 'raven-*.db' | keep_newest "$KEEP_TIMED_BACKUPS"
)

# Before the lock below, which a drain can hold for hours. A copy that fails
# never holds up a release.
if [ -L "$INDEX" ]; then
  mount_index_drive
  back_up_index || true
fi

# A slow pull or a long drain must not overlap the next run.
exec 9>/tmp/raven-update.lock
flock -n 9 || exit 0

# The compose file reads .env for raven's optional keys (TMDB_API_TOKEN), and
# Compose 2.20 here cannot treat a missing one as optional: an empty file
# means none are set.
[ -f .env ] || touch .env

# The secret files (docs/vhagar.md, "Secrets"), readable by Raven's user alone. Run
# every time, so a folder Docker made as root for the bind mount is handed back.
install -d -m 700 -o "${OWNER%:*}" -g "${OWNER#*:}" secrets
install -d -m 755 -o "${OWNER%:*}" -g "${OWNER#*:}" "$DRAIN_DIR"

if [ ! -f proxy.conf ]; then
  log "✗ proxy.conf is missing: copy apps/raven/vhagar-proxy.conf here as proxy.conf"
  exit 1
fi

other_slot() { if [ "$1" = blue ]; then echo green; else echo blue; fi; }
address_of() { if [ "$1" = blue ]; then echo 172.30.84.11; else echo 172.30.84.12; fi; }

# The slot live.conf names, or nothing before the first release onto the pair.
live_slot() {
  [ -f "$LIVE_FILE" ] || return 0
  sed -n 's/.*default \(blue\|green\);.*/\1/p' "$LIVE_FILE"
}

# Written in place, never moved over: the proxy binds this very file.
# shellcheck disable=SC2016 # $host and $raven_live are nginx's, not the shell's.
write_live() {
  printf 'map $host $raven_live { default %s; }\n' "$1" > "$LIVE_FILE"
}

is_running() {
  [ "$("$DOCKER" inspect --format '{{.State.Running}}' "$1" 2>/dev/null || true)" = true ]
}

image_of() {
  "$DOCKER" inspect --format '{{.Image}}' "$1" 2>/dev/null || true
}

# Asked from inside the slot, so it works before the proxy exists.
is_healthy() {
  "$DOCKER" exec "raven-$1" node -e \
    "fetch('http://127.0.0.1:8484/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))" \
    > /dev/null 2>&1
}

wait_healthy() {
  local waited=0
  until is_healthy "$1"; do
    if [ "$waited" -ge "$HEALTH_WAIT_SECONDS" ]; then return 1; fi
    sleep 5
    waited=$((waited + 5))
  done
}

# Requests in flight from the proxy to a slot: the proxy keeps no idle
# connection to either, so an open one is a response still going out.
connections_to() {
  "$DOCKER" exec "$PROXY_CONTAINER" sh -c \
    "netstat -tn 2>/dev/null | grep -c ' $(address_of "$1"):8484 .*ESTABLISHED' || true"
}

# Lets the slot finish what it plays, then stops it.
drain() {
  local slot="$1" waited=0 quiet=0
  is_running "raven-$slot" || return 0
  install -m 644 -o "${OWNER%:*}" -g "${OWNER#*:}" /dev/null "$DRAIN_DIR/$slot"
  log "  raven-$slot drains"
  while [ "$waited" -lt "$DRAIN_MAX_SECONDS" ] && [ "$quiet" -lt "$DRAIN_QUIET_CHECKS" ]; do
    if [ "$(connections_to "$slot")" = 0 ]; then quiet=$((quiet + 1)); else quiet=0; fi
    sleep "$DRAIN_CHECK_SECONDS"
    waited=$((waited + DRAIN_CHECK_SECONDS))
  done
  "$DOCKER" compose stop "raven-$slot"
  rm -f "$DRAIN_DIR/$slot"
  log "  raven-$slot stopped after ${waited}s"
}

live="$(live_slot)"

# The live slot is down, and Docker restarts only what once started: a start
# that failed (a share's mount not answering as its bind was made) or a
# container stopped by hand leaves nothing serving. Start it before anything else.
if [ -n "$live" ] && ! is_running "raven-$live"; then
  log "→ raven-$live is live but not running; starting it"
  "$DOCKER" compose up -d --no-deps "raven-$live"
fi

# A run cut short mid-drain (a reboot) left the old slot running: finish it.
if [ -n "$live" ]; then
  drain "$(other_slot "$live")"
fi

image="$("$DOCKER" compose config --images "raven-blue")"
"$DOCKER" compose pull --quiet "raven-blue"
pulled="$("$DOCKER" image inspect --format '{{.Id}}' "$image")"

if [ -n "$live" ]; then
  running="$(image_of "raven-$live")"
else
  running="$(image_of "$LEGACY_CONTAINER")"
fi
if [ "$pulled" = "$running" ] && is_running "$PROXY_CONTAINER"; then
  exit 0
fi

next="$(other_slot "${live:-green}")"
log "→ $image is ${pulled:7:12}; raven-${live:-(single)} runs ${running:7:12}; starting raven-$next"

backup="backups/$(date '+%Y%m%d-%H%M%S')"
mkdir -p "$backup"
if [ -f "$INDEX" ]; then
  "$SQLITE" "$INDEX" ".backup '$backup/raven.db'"
else
  log "  no index to copy yet"
fi

rm -f "$DRAIN_DIR/$next"
"$DOCKER" compose up -d --no-deps --force-recreate "raven-$next"
if ! wait_healthy "$next"; then
  "$DOCKER" compose stop "raven-$next"
  log "✗ raven-$next never answered its health check; raven-${live:-(single)} stays live"
  exit 1
fi

write_live "$next"
if [ -z "$live" ]; then
  # The one move from the single container: the port changes hands.
  "$DOCKER" stop "$LEGACY_CONTAINER" > /dev/null 2>&1 || true
  "$DOCKER" rm "$LEGACY_CONTAINER" > /dev/null 2>&1 || true
fi
if is_running "$PROXY_CONTAINER"; then
  "$DOCKER" exec "$PROXY_CONTAINER" nginx -s reload
else
  "$DOCKER" compose up -d --no-deps "$PROXY_SERVICE"
fi
log "✓ raven-$next is live on ${pulled:7:12}; the index from before is in $backup"

if [ -n "$live" ]; then
  drain "$live"
fi

# The oldest copies go, and so does the image raven ran on before, unless
# something else still uses it. Every build stays on GHCR under its commit.
find backups -mindepth 1 -maxdepth 1 -type d | keep_newest "$KEEP_BACKUPS"
if [ -n "$running" ] && [ "$running" != "$pulled" ]; then
  "$DOCKER" image rm "$running" > /dev/null 2>&1 || true
fi
