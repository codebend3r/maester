#!/usr/bin/env bash
# The ids an app shipped under before, removed from a device once the deploy has installed the app,
# so the home screen keeps one icon per app. Sourced by the device deploys, which define `say`.

# The retired ids of the app whose current bundle id or package is $1.
retired_ids_of() {
  case "$1" in
    tv.maester.raven) echo "io.github.codebend3r.raven.app" ;;
    tv.maester.wren) echo "app.netlify.wren app.netlify.wren.tv" ;;
  esac
}

# Uninstalls the retired ids of app $1 from the Apple device $2 (its UDID); $3 names it in what is
# said. devicectl answers an id the device does not hold with success, so nothing lists the apps
# first: a list read over a dropping wireless link came back empty and left the old icons. A
# dropped connection is tried twice more.
remove_retired_apple() {
  local id
  say "Removing old builds from $3"
  for id in $(retired_ids_of "$1"); do
    for _ in 1 2 3; do
      xcrun devicectl device uninstall app --device "$2" "$id" --quiet > /dev/null 2>&1 && continue 2
      sleep 5
    done
    echo "Could not remove $id from $3" >&2
  done
}

# Uninstalls the retired packages of app $1 the Android device adb acts on still holds; $2 names it.
remove_retired_android() {
  local installed id
  installed="$("$ADB" shell pm list packages 2>/dev/null | tr -d '\r' || true)"
  for id in $(retired_ids_of "$1"); do
    grep -qFx "package:$id" <<<"$installed" || continue
    say "Removing the old $id from $2"
    "$ADB" uninstall "$id" > /dev/null 2>&1 || echo "Could not remove $id from $2" >&2
  done
}
