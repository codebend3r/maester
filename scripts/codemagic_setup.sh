#!/usr/bin/env bash
# Sets a Codemagic Mac up for one of codemagic.yaml's workflows: Bun, Nx's remote cache when its
# variables are set, and what each GitHub action it is given installs.
#
#   bash scripts/codemagic_setup.sh [raven-maestro | raven-native-toolchain]...
#
# An action's one script step runs here as it is, so what it pins is named there alone. A later
# step is a new shell, so a command is linked into Homebrew's folder, which is on every step's
# path, and a variable is written to CM_ENV.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${CM_ENV:?Runs on a Codemagic Mac alone}"
BIN="$(brew --prefix)/bin"

# What an action reads and writes on a GitHub runner. CM_ENV takes the lines GITHUB_ENV does.
RUNNER_TEMP="$(mktemp -d "$HOME/runner-temp.XXXXXX")"
export RUNNER_TEMP GITHUB_ENV="$CM_ENV" GITHUB_PATH="$RUNNER_TEMP/path"
touch "$GITHUB_PATH"

# run_action <name>: a composite action's step, with the variables it sets.
run_action() {
  local step
  step="$(yq '.runs.steps[0]' ".github/actions/$1/action.yml")"
  yq '.env // {} | to_entries | .[] | "export " + .key + "=" + (.value | @sh)' <<< "$step" > "$RUNNER_TEMP/$1.sh"
  yq '.run' <<< "$step" >> "$RUNNER_TEMP/$1.sh"
  bash -eo pipefail "$RUNNER_TEMP/$1.sh"
}

# The version package.json names, as setup-bun reads it.
bun_version="$(jq -er '.packageManager | ltrimstr("bun@")' package.json)"
curl -fsSL --retry 5 https://bun.sh/install | BUN_INSTALL="$HOME/.bun" bash -s "bun-v$bun_version"
ln -sf "$HOME/.bun/bin/bun" "$BIN/bun"
ln -sf "$HOME/.bun/bin/bun" "$BIN/bunx"

for action in nx-remote-cache "$@"; do
  run_action "$action"
done
while IFS= read -r folder; do
  ln -sf "$folder"/* "$BIN/"
done < "$GITHUB_PATH"
