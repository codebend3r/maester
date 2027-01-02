#!/usr/bin/env bash
# Spellchecks the folder it is run in with typos, by the words in _typos.toml at
# the root. Each project's `spellcheck` target runs it, and the root's over the
# whole repo, so the version is pinned here alone.
set -euo pipefail

exec uvx typos@1.51.1
