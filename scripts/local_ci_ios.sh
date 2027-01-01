#!/usr/bin/env bash
# The iPhone and iPad jobs of Raven and Wren on top of local_ci_app.sh, sourced by ci_device.sh
# once tooling/ci/devices.json has named the device's own:
#
#   JOB            the device's root script, which runs each step (`$JOB <step>`)
#   DEVICE         how the step names call it: "iPhone", "iPad"
#   SIMULATOR      the simulator the job makes, boots and drives, and no other
#   FAMILY         the simulator's product family, and CI_TYPE the device type CI boots
#   APP_DIR, APP   the app's folder and the build the install puts on the simulator
#   BUILD_TARGET   the Nx target that builds it; an iPhone and its iPad run the same build
#   E2E_TARGET     the Nx target that runs the flows
# shellcheck source=scripts/local_ci_app.sh
source "$(dirname "${BASH_SOURCE[0]}")/local_ci_app.sh"

export MAESTRO_DRIVER_STARTUP_TIMEOUT=300000
export MAESTRO_CLI_NO_ANALYTICS=1
FAILURE_HINT="Maestro's screenshots and logs: ~/.maestro/tests; $FAILURE_HINT"
# Maestro runs on Java; a shell that has not read ~/.zshrc may have none on its path.
if [ -z "${JAVA_HOME:-}" ] && [ -d /opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home ]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home
fi

# Sets DEVICE_TYPE (find_device_type) and SIM_DEVICE to the simulator of that type.
find_device() {
  apple_runtime iOS iphonesimulator
  find_device_type "$FAMILY" "$CI_TYPE"
  find_simulator "$SIMULATOR" "$DEVICE_TYPE"
}

step_tools() {
  require_apple_tools iOS iphonesimulator
  install_maestro
}

step_simulator() {
  step "Boot the $DEVICE simulator"
  find_device
  boot_simulator "$SIMULATOR" "$DEVICE_TYPE"
}

step_build() {
  step 'Build for the iPhone and iPad simulator'
  CURL_HOME="$WORK" bunx nx run "$BUILD_TARGET" --excludeTaskDependencies
}

# `expo prebuild` exits 0 when `pod install` fails.
step_pods() {
  step 'Check the iPhone and iPad pods'
  cmp "$APP_DIR/ios/Podfile.lock" "$APP_DIR/ios/Pods/Manifest.lock"
}

step_install() {
  step "Install the build on the $DEVICE simulator"
  find_device
  xcrun simctl bootstatus "$SIM_DEVICE" -b
  skip_keyboard_tutorial
  xcrun simctl install "$SIM_DEVICE" "$APP"
}

# Named by its id, so the flows run on this simulator even with another one booted. A CI Mac boots
# this one alone and makes it afresh, under a new id each time: the id is part of what Nx remembers a
# pass by, so naming it there would leave a pass no later run could restore.
run_flows() {
  if [ "${GITHUB_ACTIONS:-}" = true ] || [ -n "${CI_XCODE_CLOUD:-}" ]; then
    bunx nx run "$E2E_TARGET" "$@"
    return
  fi
  bunx nx run "$E2E_TARGET" "$@" -- --device "$SIM_DEVICE"
}

# The simulator's id is part of what Nx remembers the pass by, so it is looked up first, in a
# subshell too: a Mac without the tools or the runtime yet has no pass, rather than a failed job.
flows_passed() {
  (find_device) > /dev/null 2>&1 || return 1
  find_device
  has_pass --device "$SIM_DEVICE"
}

step_e2e() {
  step 'App end to end'
  find_device
  run_flows "$@"
}

# The flows on the build already in place, once the tools, the install and the libraries are: what a
# CI Mac runs, which builds nothing.
step_flows() {
  start_fixture
  job_step simulator
  job_step install
  bun ci:app fixture_wait
  job_step e2e "$@"
}

# The whole job, each step through the root script. Run again, it reuses the simulator and a
# fixture server already listening.
run_job() {
  start_job
  job_step simulator
  job_step build
  job_step pods
  job_step install
  bun ci:app fixture_wait
  job_step e2e "$@"
}
