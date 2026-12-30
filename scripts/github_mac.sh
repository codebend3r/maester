#!/usr/bin/env bash
# Runs one of codemagic.yaml's workflows on a GitHub Mac (.github/workflows/mac-part.yml), its scripts
# in order with its variables, so a part is written once whichever Mac runs it.
#
#   bash scripts/github_mac.sh <workflow of codemagic.yaml>
set -euo pipefail
cd "$(dirname "$0")/.."

WORKFLOW="${1:?Usage: github_mac.sh <workflow of codemagic.yaml>}"
SCRATCH="$(mktemp -d)"
# Where a script leaves the variables the ones after it read, as on Codemagic.
export CM_ENV="$SCRATCH/env"
touch "$CM_ENV"

# The workflow, with its anchors filled in, as JSON.
flow="$(WORKFLOW="$WORKFLOW" yq -o=json 'explode(.) | .workflows[strenv(WORKFLOW)]' codemagic.yaml)"
[ "$flow" != null ] || { echo "codemagic.yaml has no workflow $WORKFLOW." >&2; exit 2; }

# Its variables, with Codemagic's paths read as this Mac's: the checkout, the home and Xcode, whose
# app GitHub names with an underscore.
while IFS= read -r variable; do
  export "${variable?}"
done < <(jq -r --arg checkout "$PWD" --arg home "$HOME" '
  .environment.vars | to_entries[] | "\(.key)=\(.value | tostring
    | gsub("/Users/builder/clone"; $checkout)
    | gsub("/Users/builder"; $home)
    | gsub("/Applications/Xcode-"; "/Applications/Xcode_"))"' <<< "$flow")

count="$(jq '.scripts | length' <<< "$flow")"
for ((index = 0; index < count; index++)); do
  name="$(jq -r ".scripts[$index].name" <<< "$flow")"
  jq -r ".scripts[$index].script" <<< "$flow" > "$SCRATCH/step.sh"
  while IFS= read -r variable; do
    [ -z "$variable" ] || export "${variable?}"
  done < "$CM_ENV"
  echo "::group::$name"
  if ! bash "$SCRATCH/step.sh"; then
    echo "::endgroup::"
    echo "::error title=$WORKFLOW::$name"
    exit 1
  fi
  echo "::endgroup::"
done
