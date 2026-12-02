#!/usr/bin/env bash
# Checks that the production signup-alert function can send: its secrets are set and it boots.
# `daily` also reads pg_net's answers from the last day and fails on any call the function
# did not answer with a 2xx. It prints secret names and counts only, never a value.
set -euo pipefail

: "${SUPABASE_PROJECT_REF:?Set the production project ref}"
if [[ ! "$SUPABASE_PROJECT_REF" =~ ^[a-z]{20}$ ]]; then
  echo 'Invalid production project ref' >&2
  exit 1
fi

required_secrets=(SIGNUP_ALERT_SECRET SMTP_HOST SMTP_USER SMTP_PASS RAVEN_WEB_URL)
function_url="https://$SUPABASE_PROJECT_REF.supabase.co/functions/v1/signup-alert"
# The handler answers 405 to anything but a POST once it has booted; a boot crash answers 500.
booted_status=405
failed=0

check_secrets() {
  local workdir names missing=()
  # secrets list reads no local config, so an empty workdir keeps it from needing signing_keys.json.
  workdir=$(mktemp -d)
  names=$(supabase secrets list --project-ref "$SUPABASE_PROJECT_REF" --workdir "$workdir" -o json |
    jq -r '.. | objects | select(has("name")) | .name')
  rm -rf "$workdir"
  for name in "${required_secrets[@]}"; do
    grep -qx "$name" <<< "$names" || missing+=("$name")
  done
  if [ ${#missing[@]} -gt 0 ]; then
    echo "signup-alert is missing secrets: ${missing[*]}" >&2
    failed=1
    return
  fi
  echo "signup-alert has all ${#required_secrets[@]} required secrets"
}

check_boot() {
  local status
  status=$(curl -s -o /dev/null -w '%{http_code}' --max-time 60 "$function_url")
  if [ "$status" != "$booted_status" ]; then
    echo "signup-alert answered a GET with $status, not $booted_status: it is not booting" >&2
    failed=1
    return
  fi
  echo "signup-alert boots (GET answered $booted_status)"
}

# pg_net keeps no URL with an answer, but private.post_member_mail is the project's only pg_net
# caller, so every answer is the signup-alert function's. pg_net drops answers after its ttl
# (6 hours unless pg_net.ttl says otherwise), so the window holds at most that much.
check_deliveries() {
  : "${SUPABASE_ACCESS_TOKEN:?Set a Supabase access token for the Management API}"
  local query body answer
  query="select
    count(*) filter (where status_code between 200 and 299)::int as answered,
    count(*) filter (where not coalesce(status_code between 200 and 299, false))::int as failed,
    coalesce(string_agg(distinct coalesce(status_code::text, case when timed_out then 'timed out' else 'no answer' end), ', ')
      filter (where not coalesce(status_code between 200 and 299, false)), '') as statuses
    from net._http_response where created > now() - interval '24 hours'"
  body=$(jq -n --arg query "$query" '{query: $query, read_only: true}')
  answer=$(curl -sS --fail-with-body --max-time 60 \
    -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H 'Content-Type: application/json' \
    -d "$body" "https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_REF/database/query")
  local answered failures statuses
  answered=$(jq -r '.[0].answered' <<< "$answer")
  failures=$(jq -r '.[0].failed' <<< "$answer")
  statuses=$(jq -r '.[0].statuses' <<< "$answer")
  if [ "$failures" != 0 ]; then
    echo "signup-alert failed $failures of $((answered + failures)) calls in the last day ($statuses)" >&2
    failed=1
    return
  fi
  echo "signup-alert answered all $answered calls pg_net still holds from the last day"
}

case "${1:-}" in
  deploy)
    check_secrets
    check_boot
    ;;
  daily)
    check_secrets
    check_boot
    check_deliveries
    ;;
  *)
    echo 'Expected deploy or daily' >&2
    exit 1
    ;;
esac
exit "$failed"
