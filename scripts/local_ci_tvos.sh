#!/usr/bin/env bash
# The Apple TV jobs of Raven and Wren on top of local_ci_app.sh, sourced by ci_device.sh once
# tooling/ci/devices.json has named the device's own: the Release build for the Apple TV
# simulator through ccache, the pods check, the simulator and the XCUITest the Siri Remote
# drives.
#
#   JOB            the device's root script, which runs each step (`$JOB <step>`)
#   SIMULATOR      the simulator the job makes, boots and drives, by name
#   CI_TYPE        the Apple TV's device type
#   APP_DIR, APP   the app's folder and the build the install puts on the simulator
#   XCODE_PROJECT  the Xcode project the prebuild writes, which the pods check reads
#   BUILD_TARGET   the Nx target that builds it, and E2E_TARGET the one that runs the XCUITest
# shellcheck source=scripts/local_ci_app.sh
source "$(dirname "${BASH_SOURCE[0]}")/local_ci_app.sh"

# The simulator e2e:tvos tests on, by name; an Nx input of e2e:tvos.
export TVOS_SIMULATOR="$SIMULATOR"
FAILURE_HINT="The test's result bundle: $APP_DIR/build/tvos-e2e/Logs/Test; $FAILURE_HINT"

# Sets SIM_DEVICE to the Apple TV simulator, made when there is none.
find_device() {
  apple_runtime tvOS appletvsimulator
  find_simulator "$SIMULATOR" "com.apple.CoreSimulator.SimDeviceType.$CI_TYPE"
}

step_tools() { require_apple_tools tvOS appletvsimulator; }

step_build() {
  step 'Build for the Apple TV simulator'
  CURL_HOME="$WORK" bunx nx run "$BUILD_TARGET" --excludeTaskDependencies
}

# `expo prebuild` exits 0 when `pod install` fails, and a Raven ios/ is shared with the iPhone
# build, so this checks it is the TV project with its pods installed.
step_pods() {
  step 'Check the Apple TV pods'
  grep -q 'SDKROOT = appletvos' "$APP_DIR/ios/$XCODE_PROJECT.xcodeproj/project.pbxproj"
  cmp "$APP_DIR/ios/Podfile.lock" "$APP_DIR/ios/Pods/Manifest.lock"
}

step_simulator() {
  step 'Boot the Apple TV simulator'
  apple_runtime tvOS appletvsimulator
  boot_simulator "$SIMULATOR" "com.apple.CoreSimulator.SimDeviceType.$CI_TYPE"
}

step_install() {
  step 'Install the build on the Apple TV simulator'
  find_device
  xcrun simctl bootstatus "$SIM_DEVICE" -b
  xcrun simctl install "$SIM_DEVICE" "$APP"
}

run_flows() { bunx nx run "$E2E_TARGET" "$@"; }
# shellcheck disable=SC2119  # these flows take no arguments
flows_passed() { has_pass; }

step_e2e() {
  step 'Apple TV end to end'
  find_device
  run_flows "$@"
  xcrun simctl io "$SIM_DEVICE" screenshot "$WORK/$SIMULATOR.png" > /dev/null
  echo "The simulator's screen now: $WORK/$SIMULATOR.png"
}

# The flows on the build already in place, once the tools, the install and the libraries are: what a
# CI Mac runs, which builds nothing.
step_flows() {
  start_fixture
  bun ci:app fixture_wait
  job_step simulator
  job_step install
  job_step e2e "$@"
}

# The whole job, each step through the root script.
run_job() {
  start_job
  job_step build
  job_step pods
  bun ci:app fixture_wait
  job_step simulator
  job_step install
  job_step e2e "$@"
}
