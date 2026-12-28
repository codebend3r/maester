#!/usr/bin/env bash
# Builds every library the device apps and the fixture server read, once, before both start: each
# would otherwise run these builds itself, and a build starts with `rm -rf dist`, so one could
# read a dist the other had just deleted, or one whose `@/` paths tsc-alias had yet to rewrite.
# Every library of Raven's is picked by its folder, so a new one needs no line here; only the
# desktop app reads @raven/mpv.
set -euo pipefail

bunx nx run-many -t build -p 'libs/raven/*' @shared/server --exclude @raven/mpv
