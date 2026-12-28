# @raven/mpv

Raven desktop's embedded libmpv, for macOS arm64 and Windows x64. This is a main-process
library, not an IPC surface or a separate player process. The desktop service must
resolve grants/trusted servers and allowlist player commands before calling it.

## Windows libmpv

The Windows port starts from a prebuilt libmpv rather than the source build above:
`native/windows.lock.json` pins one `mpv-dev-x86_64` archive from
[mpv-winbuild-cmake](https://github.com/shinchiro/mpv-winbuild-cmake) by its digest and
the digest of the `libmpv-2.dll` inside it. `fetch:libmpv:windows` downloads it, extracts
it with bsdtar (`tar` on macOS and on Windows), places the DLL and `include/mpv` under
`resources/win32-x64` with `provenance/build.json`, and runs `audit:native:windows`:
the DLL's digest matches the lock, its PE header says x64, it imports only Windows'
own DLLs and the Vulkan loader (every other dependency is linked in), and it exports
what the addon calls. The PR checks' `🎬 Build Raven Windows` job does this on
`windows-2025`. The archive carries no license notices; the build's own sources and
licenses are in that repository at the pinned release.

`build:native:windows` builds the same addon with MSVC and Ninja (run it from a Developer
Command Prompt): `addon.cpp` is shared with macOS,
`surface_win.cpp` hands mpv the BrowserWindow's HWND with `gpu-api=d3d11`, and the import
library comes from the DLL's own export list, since the DLL was built with MinGW. The addon
loads `libmpv-2.dll` from beside itself. `test:native:windows` runs the headless tests with
the runner's ffmpeg. `nativeTargetOf` picks `resources/darwin-arm64` or `resources/win32-x64`
for the running process.

## API and lifecycle

`openMpv({ surface, onEvent })` loads the running process's build,
`resources/<target>/raven_mpv.node` (`localAddonPath`), checks client API 2.3+
and mpv 0.40+, and returns a player. A missing library, an old
engine, or an invalid surface rejects, allowing the host to offer its fallback.
There is no system/Homebrew libmpv lookup. Keep the resource directory layout when
packaging, outside the asar. `addonPath` is for an explicit packaged resource path.

- `{ kind: 'window', handle: browserWindow.getNativeWindowHandle() }` must be created
  on Electron's macOS main thread after its content view exists. The handle must
  come from Electron, never the renderer. One surface per content view is allowed.
- `{ kind: 'headless' }` explicitly selects `vo=null`, `ao=null`. A packaged desktop
  must not select this from an environment variable. It is a native-test facility,
  not a simulated player.
- Commands, property reads and writes are asynchronous. `read({ name })` validates
  the reply using that property's guard; observed events are guarded too. Invalid
  native data is reported as an error and pending requests reject. Requests time out
  after 10 seconds. `time-pos` observations are limited to four per second.
  Safe integer writes use mpv's INT64 format (including track ids); fractional
  writes use DOUBLE. Native NODE choices read as numbers, `false` for disabled
  tracks or `'auto'` for automatic selection. Color-space hints read as booleans
  or `'auto'`, not the input spellings `yes`/`no`.
- Always `await player.destroy()` before disposing the BrowserWindow. It is
  idempotent, rejects outstanding requests, disconnects callbacks and terminates
  mpv on a worker. The layer is retained until termination completes. GC and Node's
  async environment cleanup also tear down an abandoned engine off-thread.
- `display()` reports current refresh rate, potential EDR headroom and sort-repair
  count. The desktop service must update `display-fps-override` from Electron's
  matching display and set `target-colorspace-hint=yes` only with headroom above 1,
  rechecking when the window changes display. The safe initial hint is `no`.

The content-view CAMetalLayer sits below Chromium, not inside WebContentsView.
An instance-specific subclass repairs Chromium's subview sorting and restores its
original class on destruction. The view passes hit tests through and is not an
accessibility element. Drawable size follows view/backing-scale changes. The
second mpv patch polls it on every VO event turn and caps idle sleep at 50 ms,
including while paused. The page background must be transparent during native
playback. DevTools must open detached: docked DevTools can hide the video behind an
opaque Chromium view. Electron integration and the visual surface checklist belong
to P5, not the headless tests.

## Reproducible source build

After installing the native toolchain, run from the repository root:

```sh
bun mpv:native
```

The root command defaults `DEVELOPER_DIR` to `/Applications/Xcode.app/Contents/Developer`,
respecting an explicit override. Nx orders the tests after `build:native`, which depends on
`fetch:libmpv`, both cached, and the audit after `record:sources`, which is not: it refreshes the
HEAD-specific sources and provenance after every cache restoration, rebase or squash.
Direct Nx native targets also follow these dependencies, but need `DEVELOPER_DIR` supplied
when the system's `xcode-select` points to Command Line Tools.

`fetch:sources` is portable and only downloads source. The remaining targets need
macOS arm64, Xcode with its Metal Toolchain, cmake, ninja, meson, pkgconf, Python 3,
make, patch and the normal Apple command-line tools. They never install tools or
change `xcode-select`. Supply `DEVELOPER_DIR` explicitly when necessary. CI uses
Xcode 26.6 on the standard `macos-26` arm64 runner and may install Apple's Metal
component on that disposable runner only. No local system installation is implied.

`fetch:libmpv` is a cached Nx target (about 7 minutes cold), keyed on the source lock, the
patches, the build scripts in `src/build/`, node-addon-api's version and the Xcode version. The
addon's sources and build, the audit, the tests and the package version stay out of the key: the
audit only accepts or rejects what the build made, and `record:sources` reruns it. `build:native`
is cached too, on those inputs and the addon's own sources and tools. CI's Nx remote
cache on Balerion (`scripts/nx-cache/README.md`) serves the build to every later run with the
same inputs. Without it nothing carries it from one run to the next: Nx 24 keeps its local
cache under `~/.nx/<workspace id>/cache` and finds an entry only through a database named for
the machine, so each fresh runner builds libmpv from source.
Homebrew may provide build tools, never the shipped runtime dependencies.
Both MoltenVK Xcode stages keep separate derived-data directories under
`native-build/xcode-derived-data`, outside the upstream packaging cleanup of
`External/build/Intermediates`. External dependency framework packaging remains enabled.

`native/sources.lock.json` pins every runtime source and build-time source dependency
to an immutable official upstream Git commit and SHA-256 of that commit's GitHub
source archive. The hashes were measured from actual upstream downloads and are
checked on every fetch/cache read. They are not claims of detached upstream
signatures. MoltenVK's seven external revisions are cross-checked against its own
pinned revision files. Libplacebo's fast_float, Jinja and MarkupSafe sources are
pinned to its upstream submodule revisions. No Meson download fallbacks, recursive
moving branches or vendor binary packages are used.

The graph builds mpv 0.41.0, FFmpeg 8.1.2, libplacebo 7.360.1, MoltenVK 1.4.2,
dav1d 1.5.3, libass 0.17.5 and their pinned dependencies. FFmpeg's native decoders,
VideoToolbox, dav1d, SecureTransport and subtitle decoders are enabled; libplacebo
uses glslang and Dolby Vision reshaping. LuaJIT supports mpv's built-in stats script.
User config/scripts, ytdl, OSC, default bindings and VO keyboard input are disabled.
The profile enables gpu-next, hardware decoding, display-resample, HDR peak detection,
multichannel PCM and a forced 1 GiB forward/256 MiB backward demuxer cache.

Dependencies are static except libmpv and MoltenVK. Every non-system dylib dependency
must resolve inside the resource directory; `audit:native` rejects host install
names, host rpaths, missing source archives, non-arm64 binaries or invalid signatures.
Install IDs are `@rpath`, library rpaths are loader-relative, and each Mach-O is
signed ad hoc.

glslang 16 keeps all its code in `libglslang.a` and `libglslang-default-resource-limits.a`;
`SPIRV`, `MachineIndependent`, `OSDependent` and `GenericCodeGen` are empty compatibility
archives. libplacebo's meson finds only those four (it searches `vulkan-sdk` for them but
not for the two real ones), and names no C++ runtime, so the libmpv link adds
`-lglslang -lglslang-default-resource-limits -lc++` itself (`src/build/linkage.ts`).
mpv's default `b_lundef=false` linked libmpv with `-undefined dynamic_lookup`, which
shipped that gap as unresolved symbols and crashed the window surface in
`pl_glslang_init`; the build passes `-Db_lundef=true` so a missing library fails the link.
`audit:native` also reads `nm`: each undefined symbol must bind to a library the file
loads (only the addon may look up N-API and libuv from its host), and libmpv must define
glslang.

The addon uses node-addon-api 8.9.2 and N-API 8 with Node 24.19.0 headers checked
against Node's official SHASUMS256.txt, independent of Electron's ABI. The headers and
corresponding Node license are checksum-locked in the build script; cmake-js uses that
project-local header directory rather than a host download cache. Build provenance records
the repository revision, compiler, SDK, patches and artifact hashes. This is a pinned
build recipe, not a claim of byte-identical output across different Apple SDKs.

### Resources and source parity

Generated files are ignored, never checked in:

- `resources/darwin-arm64/`: addon, two dylibs and provenance/license notices.
- `native-build/prefix/`: build-only headers, static archives and ffmpeg fixture
  generator. Its CLI is not a desktop runtime resource.
- `native-build/source-bundle/`: every verified upstream source archive, the
  patches, build scripts, node-addon-api source, the Bun lockfile and an archive of
  the exact Git revision CI built. CI uploads this alongside the native resources.

The moltenvk patch is copied unchanged from MPVKit 1.0.0, commit
`288527dffbc6d3e63cce147fc7b520c64a791603`, and compared byte-for-byte during the
build. Its mpv code retains LGPL notices. `0002-moltenvk-resize.patch` is Raven's
change on top of that patch and retains the file's license. Main mpv is built GPL;
FFmpeg is LGPL in this graph. Bundling them does not remove the GPL source and
notice obligations of a distributed application. Notices for all pinned sources
and node-addon-api accompany resources; original archives preserve complete source
and licenses. P7 must distribute the matching source bundle/source offer with its
application artifacts, not substitute Homebrew binaries or omit notices. Final app
signing and notarization remain P7 responsibilities.

`0003-coreaudio-unregister-hotplug-on-init-failure.patch` removes the CoreAudio
output's device-change listener when its init fails. Raven falls back from
`coreaudio` to `avfoundation` when macOS refuses the channel layout, and the
listener left behind pointed at the freed output, so the next device change
(headphones, AirPlay, sleep and wake) crashed the app on CoreAudio's
notification queue.

## Tests and acceptance boundary

```sh
bunx nx run-many -p @raven/mpv -t build typecheck lint:ts format:check test
```

Generic `build` compiles TypeScript only. Generic tests validate the wrapper using
an injected boundary fixture; they do not load libmpv or make native claims. Ubuntu
verify does not need Apple frameworks, libmpv or a Metal toolchain.

`test:native` runs in Node via tsx (the Electron main-process runtime family), not
Bun's N-API implementation. It loads our actual addon and source-built libmpv. Our source-built
ffmpeg generates an MKV with video, two audio tracks, an embedded subtitle and a
sidecar. Tests exercise hardening, load, observed properties, seek, audio/subtitle
selection, stop, file-open errors, invalid handles, idempotent shutdown and 100
load/stop/destroy cycles, fractional property writes and native choice reads/observations.
Subprocesses repeatedly race queued wakeups with explicit destruction, GC and worker
N-API environment shutdown. The raw addon's `lifecycleCounts()` diagnostic reports
process-wide owners, TSFNs and mpv handles, so the parent checks actual reclamation
after each worker exits rather than just a successful exit code. Abandoned owners
remain held by their async cleanup hooks until environment exit, even after GC
terminates their mpv handles. A timer running across the load cycles is a liveness
check, not a p99 performance measurement.

`test:native` is a cached Nx target, keyed on this project's files (the native sources and
build scripts among them), its dependencies' production files and the Xcode version, which
together fix the addon and libmpv it loads. A run whose inputs match an earlier pass restores
that pass. The test process loads built resources, which Nx first builds or restores through
`build:native`. The audit's prerequisite is `record:sources`, never cached, which writes the current
HEAD's source receipt. A source receipt mismatch must be repaired by that target, not by weakening
the audit or manually relabeling cached provenance.

Local P3 implementation/review readiness can be conditional on generic gates and
syntax-only Objective-C++ checks when the developer's Metal Toolchain is absent.
Those checks do not prove native linking, playback, packaging or visual behavior.
The publication checkpoint must wait for exact-head Desktop CI build, audit,
real native-test PASS and matching native/source artifacts before accepting P3 or
starting P4. XDR, 120 Hz, Electron z-order/fullscreen/resize behavior and the codec
manual matrix remain explicitly pending until P5 hardware/UI validation.
