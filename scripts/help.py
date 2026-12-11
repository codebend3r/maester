"""Print every root `package.json` script, grouped, with what each one does.

    bun run help                 grouped and coloured
    bun run help -- --plain      no colour, as when piped or with NO_COLOR set
    bun run help -- --markdown   docs/commands.md, which this writes: never edit it by hand

`GROUPS` is the one place a script is described. `tests/test_help.py` fails when the root
`package.json` gains a script this file does not describe, or loses one it still does, and
when `docs/commands.md` is not what `--markdown` writes, so neither drifts from what `bun run`
can actually run.
"""

import argparse
import json
import os
import shutil
import sys
import textwrap
import unicodedata
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


@dataclass(frozen=True)
class Command:
    name: str
    summary: str
    # What the command needs beyond the core tools, shown as a tag: "macOS", "Docker", ...
    needs: str = ""


@dataclass(frozen=True)
class Group:
    title: str
    blurb: str
    colour: str
    commands: tuple[Command, ...]


# ANSI SGR codes: a group's colour paints its heading and its commands' names.
COLOURS = {
    "green": "32",
    "yellow": "33",
    "blue": "34",
    "magenta": "35",
    "cyan": "36",
    "red": "31",
    "bright_blue": "94",
    "bright_magenta": "95",
}

GROUPS: tuple[Group, ...] = (
    Group(
        "Everyday checks",
        "What to run before a push; the pre-push hook runs the same checks.",
        "green",
        (
            Command(
                "verify",
                "Every check at once: spelling, one command per script, dead "
                "code and CSS, lint, format, typecheck, unit and screen tests, every build, "
                "Lighthouse and axe-core.",
            ),
            Command(
                "verify:uncached",
                "verify, ignoring Nx's cache, after a toolchain change.",
            ),
            Command(
                "verify:push",
                "What the pre-push hook runs: verify without dead code, dead CSS, Lighthouse and axe-core, in one Nx run.",
            ),
            Command(
                "affected",
                "The repo-wide checks, then lint, format, typecheck, tests and builds only for "
                "the projects your branch changed.",
            ),
            Command(
                "affected:tasks",
                "The per-project half of affected, without the repo-wide checks.",
            ),
            Command("build", "Builds every project."),
            Command("test", "Every project's unit tests."),
            Command("test:screens", "The device app's render tests under jest-expo."),
            Command("typecheck", "Typechecks every TypeScript project."),
        ),
    ),
    Group(
        "Lint and format",
        "Style and static checks across Python, TypeScript and SCSS.",
        "cyan",
        (
            Command("lint", "Lints Python (ruff), TypeScript (oxlint) and SCSS (gale)."),
            Command("lint:py", "Lints the Python with Sparrow's pinned ruff."),
            Command("lint:ts", "Lints the TypeScript with oxlint."),
            Command("lint:css", "Lints the SCSS with gale."),
            Command("lint:fix", "Fixes what the three linters can fix on their own."),
            Command("format", "Formats every project (oxfmt, ruff format)."),
            Command("format:check", "Fails on any file the formatters would change."),
            Command(
                "lint-staged",
                "Lints and formats only the staged files, as the pre-commit hook does.",
            ),
        ),
    ),
    Group(
        "Repo rules",
        "Workspace-wide checks for rules no linter covers.",
        "yellow",
        (
            Command("spellcheck", "Spellchecks the repo with typos."),
            Command(
                "one-command-per-script",
                "Fails on a package.json script chained with &&, || or ;.",
            ),
            Command("dead-code", "Finds unused exports, files and dependencies with knip."),
            Command("dead-css", "Finds SCSS module classes no component reads."),
            Command(
                "claude-audit",
                "Has Claude Code read your unpushed commits against the CLAUDE.md files for the "
                "rules no linter checks.",
                "Claude Code",
            ),
            Command("graph", "Opens Nx's interactive project graph in the browser."),
        ),
    ),
    Group(
        "Dev servers",
        "Run a product locally; each reads the .env beside its compose file.",
        "magenta",
        (
            Command("dev:raven", "Raven's server, shared UI and web app, with hot reload."),
            Command(
                "dev:raven:prod",
                "Raven's web app and UI against the live server on Vhagar, with no local server.",
            ),
            Command(
                "dev:raven:vhagar",
                "Raven's web app and UI against Vhagar over the home network, playing straight "
                "from it. The fastest way to load and play at home.",
                "Vhagar",
            ),
            Command(
                "dev:raven:db",
                "Replaces the local Raven database with a copy of Vhagar's, paths rewritten to "
                "this Mac's mounts. Stop the dev server first.",
                "Vhagar",
            ),
            Command("dev:raven:splash", "Raven's splash page (maester.tv) with hot reload."),
            Command(
                "web:build",
                "Builds Raven's web app, as Netlify and the desktop app ship it.",
            ),
            Command("build:raven:splash", "Builds Raven's splash page."),
            Command(
                "preview:raven:splash",
                "Serves the built splash page, as Netlify would.",
            ),
            Command("dev:wren:web", "Raven's server and Wren on the web, with hot reload."),
            Command("build:wren:web", "Builds Wren on the web, as Netlify does."),
            Command("dev:sparrow", "Sparrow's API and chat page."),
            Command("sandbox:sparrow", "Sparrow's sandbox for testing its answers."),
        ),
    ),
    Group(
        "Raven device app",
        "Expo on react-native-tvos: iPhone, iPad, Apple TV and Android TV.",
        "blue",
        (
            Command("app:start", "Starts Metro for a dev client.", "watchman"),
            Command("app:server", "Raven's dev server, for the app to talk to."),
            Command(
                "app:dev:ios",
                "A Debug build on the iPhone simulator, against Metro.",
                "Xcode",
            ),
            Command(
                "app:dev:ipad",
                "A Debug build on the iPad simulator, against Metro.",
                "Xcode",
            ),
            Command(
                "app:dev:tvos",
                "A Debug build on the Apple TV simulator, against Metro.",
                "Xcode",
            ),
            Command(
                "app:prebuild:ios",
                "Generates the iPhone and iPad native project and its pods.",
                "Xcode",
            ),
            Command(
                "app:prebuild:tvos",
                "Generates the Apple TV native project and its pods.",
                "Xcode",
            ),
            Command(
                "app:prebuild:android-tv",
                "Generates the Android TV native project.",
                "Android SDK",
            ),
            Command(
                "app:prebuild:android",
                "Generates the Android phone native project.",
                "Android SDK",
            ),
            Command("app:build:ios", "A Release build for the iPhone simulator.", "Xcode"),
            Command("app:build:tvos", "A Release build for the Apple TV simulator.", "Xcode"),
            Command(
                "app:build:android-tv",
                "A Release APK for Android TV, to install on the emulator or a TV.",
                "Android SDK",
            ),
            Command(
                "app:build:android",
                "A Release APK for Android phones, to install on the emulator or a phone.",
                "Android SDK",
            ),
            Command(
                "app:deploy:ios",
                "Builds the signed Release and puts it on every paired iPhone and iPad.",
                "Xcode",
            ),
            Command(
                "wren:deploy:ios",
                "Builds Wren's signed Release and puts it on every paired iPhone and iPad.",
                "Xcode",
            ),
            Command(
                "wren:testflight:ios",
                "Archives Wren for the iPhone and iPad and uploads it to TestFlight.",
                "Xcode",
            ),
            Command(
                "wren:play:android",
                "A signed App Bundle of Wren for Android phones for Google Play, under the upload key.",
                "Android SDK",
            ),
            Command(
                "wren:build:android",
                "Wren's Release APK for Android phones.",
                "Android SDK",
            ),
            Command(
                "wren:e2e",
                "Wren's Maestro flows on the iPhone simulator, against the fixture server.",
                "Maestro",
            ),
            Command(
                "wren:e2e:ipad",
                "The same flows on an iPad simulator, a target of their own.",
                "Maestro",
            ),
            Command(
                "wren:e2e:android",
                "Wren's Maestro flows on the Android phone emulator ANDROID_SERIAL names.",
                "emulator",
            ),
            Command(
                "deploy:devices",
                "Puts Raven and Wren on both TVs and on every paired iPhone and iPad.",
                "Xcode",
            ),
            Command(
                "app:deploy:tvos",
                "Builds the signed Release and puts it on the paired Apple TV.",
                "Xcode",
            ),
            Command(
                "app:testflight:ios",
                "Archives the iPhone and iPad app and uploads it to TestFlight.",
                "Xcode",
            ),
            Command(
                "app:testflight:tvos",
                "Archives the Apple TV app and uploads it to TestFlight.",
                "Xcode",
            ),
            Command(
                "app:play:android",
                "A signed App Bundle of the phone app for Google Play, under the upload key.",
                "Android SDK",
            ),
            Command(
                "app:play:android-tv",
                "A signed App Bundle of the Android TV app for Google Play, under the upload key.",
                "Android SDK",
            ),
            Command(
                "app:play:upload-key",
                "Makes Google Play's upload key once and keeps its password in the Keychain.",
                "Android SDK",
            ),
            Command(
                "app:deploy:android-tv",
                "Builds the Release APK and puts it on the Android TV over adb, found over mDNS.",
                "Android SDK",
            ),
            Command(
                "app:deploy:android",
                "Builds the Release APK and puts it on the Android phone or emulator adb sees.",
                "Android SDK",
            ),
            Command(
                "app:deploy:tvs",
                "Puts the checked-out app on the Android TV, then on the Apple TV.",
                "Xcode",
            ),
            Command(
                "app:e2e",
                "The Maestro flows on the iPhone simulator, against the fixture server.",
                "Maestro",
            ),
            Command(
                "app:e2e:ipad",
                "The touch Maestro flows on an iPad simulator, a target of their own.",
                "Maestro",
            ),
            Command(
                "app:e2e:tvos",
                "The Siri Remote XCUITest on the Apple TV simulator.",
                "Xcode",
            ),
            Command(
                "app:e2e:android-tv",
                "The Maestro flows on the Android TV emulator, driven by the remote.",
                "emulator",
            ),
            Command(
                "app:e2e:android",
                "The touch Maestro flows on the Android phone emulator ANDROID_SERIAL names.",
                "emulator",
            ),
        ),
    ),
    Group(
        "Wren on TV",
        "Expo on react-native-tvos: Wren, Raven's music app, on Apple TV and Android TV.",
        "blue",
        (
            Command(
                "wren:tv:dev:tvos",
                "Wren on TV's development build on the wren-tv Apple TV simulator, against Metro.",
                "Xcode",
            ),
            Command(
                "wren:tv:dev:android-tv",
                "Wren on TV's development build on the Android TV emulator or TV adb sees.",
                "Android SDK",
            ),
            Command(
                "wren:tv:build:tvos",
                "The Release build for the Apple TV simulator, with a brief log.",
                "Xcode",
            ),
            Command(
                "wren:tv:build:android-tv",
                "The Release APK for Android TV.",
                "Android SDK",
            ),
            Command(
                "wren:tv:deploy:tvos",
                "Builds the signed Release and puts it on the paired Apple TV.",
                "Xcode",
            ),
            Command(
                "wren:tv:deploy:android-tv",
                "Builds the Release APK and puts it on the Android TV over adb, found over mDNS.",
                "Android SDK",
            ),
            Command(
                "wren:tv:testflight:tvos",
                "Archives Wren for the Apple TV and uploads it to TestFlight.",
                "Xcode",
            ),
            Command(
                "wren:tv:play:android-tv",
                "A signed App Bundle of Wren for Android TV for Google Play, under the upload key.",
                "Android SDK",
            ),
            Command(
                "wren:tv:deploy:tvs",
                "Puts the checked-out Wren on TV on the Android TV, then on the Apple TV.",
                "Xcode",
            ),
            Command(
                "wren:tv:e2e:tvos",
                "The Siri Remote XCUITest on the Apple TV simulator.",
                "Xcode",
            ),
            Command(
                "wren:tv:e2e:android-tv",
                "The remote's Maestro flows on the Android TV emulator.",
                "emulator",
            ),
        ),
    ),
    Group(
        "Wren for Mac",
        "Wren's web app in an Electron window on macOS.",
        "bright_magenta",
        (
            Command(
                "wren:desktop:dev",
                "Wren for Mac unpackaged, on the web app's build.",
                "macOS",
            ),
            Command(
                "wren:desktop:build",
                "Builds Wren for Mac's main process and the web app.",
            ),
            Command("wren:desktop:make", "Packages Wren for Mac: the dmg and zip.", "macOS"),
            Command(
                "wren:desktop:e2e",
                "The 🎵 E2E Wren Mac desktop job: Playwright drives Wren for Mac against a fixture server.",
                "macOS + ffmpeg",
            ),
            Command(
                "wren:desktop:deploy",
                "Replaces /Applications/Wren.app with what wren:desktop:make packaged, and opens it.",
                "macOS",
            ),
        ),
    ),
    Group(
        "Raven desktop",
        "The Electron app on macOS and Windows, with libmpv.",
        "bright_magenta",
        (
            Command(
                "desktop:dev",
                "Raven in Electron with the web app's dev build.",
                "macOS",
            ),
            Command("desktop:build", "Builds Raven's main process, preload and web app."),
            Command("desktop:test:native", "The libmpv player's native tests.", "macOS"),
            Command(
                "desktop:e2e",
                "Playwright drives the real pages against a fixture server.",
                "macOS",
            ),
            Command(
                "desktop:e2e:windows",
                "The same suite on Windows, with the specs only Windows has.",
                "Windows + ffmpeg",
            ),
            Command(
                "desktop:make",
                "Packages Raven: the dmg and zip, or Squirrel's installer on Windows.",
            ),
            Command(
                "desktop:audit:bundle",
                "Checks the packaged engine's binaries and their imports.",
            ),
            Command(
                "desktop:smoke:packaged",
                "Launches the packaged app and checks it starts and quits. Uses your own "
                "~/Library/Application Support/raven.",
                "macOS",
            ),
            Command(
                "desktop:deploy",
                "Replaces /Applications/Raven.app with what desktop:make packaged, and opens it.",
                "macOS",
            ),
            Command(
                "desktop:release:assets",
                "Names and gathers the release's files for upload.",
            ),
            Command(
                "mpv:native",
                "Builds the pinned libmpv and the addon, then runs its audit and native tests.",
                "macOS + Xcode",
            ),
            Command(
                "mpv:native:windows",
                "The Windows addon's audit and native tests against the pinned libmpv DLL.",
                "Windows",
            ),
        ),
    ),
    Group(
        "Pull request checks, locally",
        "Each runs one CI job from pull-request-checks.yml or e2e-tests.yml on this machine.",
        "red",
        (
            Command(
                "ci:docker",
                "The ✅ Checks job inside an Ubuntu 24.04 container.",
                "Docker",
            ),
            Command(
                "ci:raven:ios",
                "The 🎬 Build Raven iPhone job and its end to end job: every ci:raven:ios step below, in order.",
                "macOS + Xcode",
            ),
            Command(
                "ci:raven:ios:tools",
                "Its tools: Homebrew's, Maestro and the iOS simulator runtime.",
                "macOS + Xcode",
            ),
            Command(
                "ci:raven:ios:simulator",
                "Boots the raven-phone iPhone simulator, making it when there is none.",
                "macOS + Xcode",
            ),
            Command(
                "ci:raven:ios:build",
                "The fixture's Release build for the iPhone simulator.",
                "macOS + Xcode",
            ),
            Command(
                "ci:raven:ios:pods",
                "Checks the build's pod install finished.",
                "macOS + Xcode",
            ),
            Command(
                "ci:raven:ios:install",
                "Installs the build on the iPhone simulator.",
                "macOS + Xcode",
            ),
            Command(
                "ci:raven:ios:e2e",
                "The touch Maestro flows on the iPhone simulator.",
                "macOS + Xcode",
            ),
            Command(
                "ci:raven:tvos",
                "The 🎬 Build Raven Apple TV job and its end to end job.",
                "macOS + Xcode",
            ),
            Command(
                "ci:raven:tvos:build",
                "The Apple TV job's Release build for the simulator, with a brief log.",
                "macOS + Xcode",
            ),
            Command(
                "ci:raven:android-tv",
                "The 🎬 Build Raven Android TV job and its end to end job: every ci:raven:android-tv step below, in order.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android-tv:tools",
                "Its tools: Android Studio, the SDK, the TV system image and Maestro.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android-tv:emulator",
                "Starts the raven_tv emulator, making it when there is none.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android-tv:build",
                "The fixture's Release APK for the emulator.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android-tv:emulator:wait",
                "Waits for the emulator to boot and turns its animations off.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android-tv:install",
                "Installs the APK on the emulator.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android-tv:e2e",
                "The remote's Maestro flows on the emulator.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android",
                "The 🎬 Build Raven Android phone job and its end to end job: every ci:raven:android step below, in order.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android:tools",
                "Its tools: Android Studio, the SDK, the phone system image and Maestro.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android:emulator",
                "Starts the raven_phone emulator, making it when there is none.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android:build",
                "The fixture's Release APK for the phone emulator.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android:emulator:wait",
                "Waits for the phone emulator to boot and turns its animations off.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android:install",
                "Installs the APK on the phone emulator.",
                "Android SDK",
            ),
            Command(
                "ci:raven:android:e2e",
                "The touch Maestro flows on the phone emulator.",
                "Android SDK",
            ),
            Command("ci:app:install", "The device app jobs' bun install."),
            Command(
                "ci:app:libraries",
                "Builds the libraries the fixture server and the device app read.",
            ),
            Command(
                "ci:app:fixture",
                "The device app jobs' fixture server on :8490, in the foreground.",
                "ffmpeg",
            ),
            Command(
                "ci:app:fixture:wait",
                "Waits up to three minutes for the fixture server to answer.",
            ),
            Command(
                "ci:raven:ipad",
                "The 🎬 E2E Raven iPad job: the iPhone job's build on an iPad simulator, every step in order.",
                "macOS + Xcode",
            ),
            Command(
                "ci:raven:ipad:simulator",
                "Boots the iPad simulator, making it when there is none.",
                "macOS + Xcode",
            ),
            Command(
                "ci:raven:ipad:install",
                "Installs the build on the iPad simulator.",
                "macOS + Xcode",
            ),
            Command(
                "ci:raven:ipad:e2e",
                "The touch Maestro flows on the iPad simulator.",
                "macOS + Xcode",
            ),
            Command(
                "ci:wren:ios",
                "The 🎵 Build Wren iPhone job and its end to end job.",
                "macOS + Xcode",
            ),
            Command(
                "ci:wren:ipad",
                "The 🎵 E2E Wren iPad job: the iPhone job's build and flows on an iPad simulator.",
                "macOS + Xcode",
            ),
            Command(
                "ci:wren:android",
                "The 🎵 Build Wren Android job and its end to end job: every ci:wren:android step below, in order.",
                "Android SDK",
            ),
            Command(
                "ci:wren:android:tools",
                "Its tools: Android Studio, the SDK, the phone system image and Maestro.",
                "Android SDK",
            ),
            Command(
                "ci:wren:android:emulator",
                "Starts the wren_phone emulator, making it when there is none.",
                "Android SDK",
            ),
            Command(
                "ci:wren:android:build",
                "The fixture's Wren Release APK for the phone emulator.",
                "Android SDK",
            ),
            Command(
                "ci:wren:android:emulator:wait",
                "Waits for the phone emulator to boot and turns its animations off.",
                "Android SDK",
            ),
            Command(
                "ci:wren:android:install",
                "Installs Wren's APK on the phone emulator.",
                "Android SDK",
            ),
            Command(
                "ci:wren:android:e2e",
                "Wren's Maestro flows on the phone emulator.",
                "Android SDK",
            ),
            Command(
                "ci:wren:tv:tvos",
                "The 🎵 Build Wren Apple TV job and its end to end job.",
                "macOS + Xcode",
            ),
            Command(
                "ci:wren:tv:tvos:build",
                "The Wren Apple TV job's Release build for the simulator.",
                "macOS + Xcode",
            ),
            Command(
                "ci:wren:tv:android-tv",
                "The 🎵 Build Wren Android TV job and its end to end job: every step below, in order.",
                "Android SDK",
            ),
            Command(
                "ci:wren:tv:android-tv:tools",
                "Its tools: Android Studio, the SDK, the TV system image and Maestro.",
                "Android SDK",
            ),
            Command(
                "ci:wren:tv:android-tv:emulator",
                "Starts the raven_tv emulator, making it when there is none.",
                "Android SDK",
            ),
            Command(
                "ci:wren:tv:android-tv:build",
                "The fixture's Wren on TV Release APK for the emulator.",
                "Android SDK",
            ),
            Command(
                "ci:wren:tv:android-tv:emulator:wait",
                "Waits for the emulator to boot and turns its animations off.",
                "Android SDK",
            ),
            Command(
                "ci:wren:tv:android-tv:install",
                "Installs Wren on TV's APK on the emulator.",
                "Android SDK",
            ),
            Command(
                "ci:wren:tv:android-tv:e2e",
                "Wren on TV's Maestro flows on the emulator.",
                "Android SDK",
            ),
            Command("ci:desktop:e2e", "The 🎬 E2E Raven Mac desktop job.", "macOS"),
            Command(
                "web:e2e",
                "The 🌐 E2E Raven web job: Playwright drives the web app against a fixture server.",
                "Chrome + ffmpeg",
            ),
            Command(
                "wren:web:e2e",
                "The 🎵 E2E Wren web job: Playwright drives Wren on the web against a fixture server.",
                "Chrome + ffmpeg",
            ),
            Command(
                "splash:e2e",
                "The 🏠 E2E maester.tv job: Playwright drives the built site, with no server.",
                "Chrome",
            ),
            Command(
                "lighthouse",
                "Lighthouse on both web apps, one after the other, against their floors.",
                "Chrome + ffmpeg",
            ),
            Command(
                "raven:web:lighthouse",
                "The 🔦 Lighthouse Raven web job: Raven's web app against its floors, Nx cached.",
                "Chrome + ffmpeg",
            ),
            Command(
                "wren:web:lighthouse",
                "The 🔦 Lighthouse Wren web job: Wren on the web against its floors, Nx cached.",
                "Chrome + ffmpeg",
            ),
            Command(
                "axe",
                "axe-core over both web apps' pages, locally: fails on any WCAG 2.2 A or AA violation.",
                "Chrome + ffmpeg",
            ),
            Command(
                "axe:ci",
                "The ♿ axe-core job: the same scan with GitHub annotations and an HTML report.",
                "Chrome + ffmpeg",
            ),
            Command(
                "e2e",
                "Every end to end suite this system can run, past Nx's cache, through all failures, with a table at the end (the run-all-e2e skill).",
                "macOS + Xcode + Android SDK",
            ),
        ),
    ),
    Group(
        "Help",
        "This list.",
        "bright_blue",
        (Command("help", "Lists every command, grouped, with what it does."),),
    ),
)


def described() -> list[str]:
    """Every script name the groups describe, in the order they are listed."""
    return [command.name for group in GROUPS for command in group.commands]


def root_scripts() -> list[str]:
    """The root package.json's script names."""
    return list(json.loads((ROOT / "package.json").read_text())["scripts"])


@dataclass(frozen=True)
class Style:
    """Wraps text in ANSI codes, or leaves it alone when colour is off."""

    on: bool

    def __call__(self, text: str, *codes: str) -> str:
        return f"\x1b[{';'.join(codes)}m{text}\x1b[0m" if self.on and codes else text


BOLD = "1"
DIM = "2"
# A requirement tag's colour, the same in every group.
TAG = COLOURS["yellow"]
NBSP = chr(0xA0)  # a no-break space, written out so it cannot pass for a space


def render(*, colour: bool, width: int) -> str:
    style = Style(colour)
    name_width = max(len(name) for name in described())
    # The summary column starts after "  bun <name>  ".
    indent = 2 + len("bun ") + name_width + 2
    summary_width = max(width - indent, 30)
    intro = (
        "Run any of them from the repo root with bun <command>. "
        "build, help and test need bun run, since Bun has commands of its own by those names. "
        "A tag in brackets names what a command needs beyond the core tools."
    )
    lines = [
        style("maester commands", BOLD),
        *(style(line, DIM) for line in textwrap.wrap(intro, width)),
        "",
    ]
    for group in GROUPS:
        tint = COLOURS[group.colour]
        lines.append(style(f"▌ {group.title}", BOLD, tint))
        lines.extend(style(f"  {line}", DIM) for line in textwrap.wrap(group.blurb, width - 2))
        for command in group.commands:
            # The tag's spaces are held together while wrapping, so it never splits over two lines.
            tag = f"[{command.needs.replace(' ', NBSP)}]" if command.needs else ""
            text = f"{command.summary} {tag}" if tag else command.summary
            first, *rest = [
                line.replace(tag, style(tag, TAG)).replace(NBSP, " ") if tag else line
                for line in textwrap.wrap(text, summary_width)
            ]
            name = style("bun ", DIM) + style(command.name.ljust(name_width), BOLD, tint)
            lines.append(f"  {name}  {first}")
            lines.extend(" " * indent + line for line in rest)
        lines.append("")
    return "\n".join(lines)


def cell_width(text: str) -> int:
    """How many columns text takes in a monospaced table: an emoji or other wide character takes two."""
    return sum(2 if unicodedata.east_asian_width(char) in "WF" else 1 for char in text)


def markdown_table(rows: list[tuple[str, ...]]) -> list[str]:
    """A table padded as oxfmt pads one, so the written file passes the format check."""
    widths = [max(cell_width(row[i]) for row in rows) for i in range(len(rows[0]))]

    def line(cells: tuple[str, ...]) -> str:
        padded = (
            cell + " " * (width - cell_width(cell))
            for cell, width in zip(cells, widths, strict=True)
        )
        return f"| {' | '.join(padded)} |"

    rule = tuple("-" * width for width in widths)
    return [line(rows[0]), line(rule), *(line(row) for row in rows[1:])]


def render_markdown() -> str:
    """docs/commands.md: every group as a table of its commands."""
    lines = [
        "<!-- Written by scripts/help.py --markdown from its GROUPS; edit them, never this file. -->",
        "",
        "# Commands",
        "",
        "Every script in the root `package.json`, grouped. Run any of them from the repo root with "
        "`bun <command>` (`build`, `help` and `test` need `bun run`, since Bun has commands of its own by "
        "those names); `bun run help` prints the same list in the terminal, and "
        "[Pull request checks, locally](ci-commands.md) explains the `ci:*` commands. The Needs "
        "column names what a command needs beyond Bun, uv and ffmpeg.",
    ]
    for group in GROUPS:
        rows = [("Command", "What it does", "Needs")]
        rows.extend(
            (f"`{command.name}`", command.summary.replace("|", "\\|"), command.needs)
            for command in group.commands
        )
        lines.extend(["", f"## {group.title}", "", group.blurb, "", *markdown_table(rows)])
    return "\n".join(lines) + "\n"


def wants_colour(*, plain: bool) -> bool:
    """Colour only on a terminal, and never with --plain or NO_COLOR (no-color.org)."""
    if plain or "NO_COLOR" in os.environ:
        return False
    return "FORCE_COLOR" in os.environ or sys.stdout.isatty()


def main() -> None:
    parser = argparse.ArgumentParser(description="List every root command with what it does.")
    parser.add_argument("--plain", action="store_true", help="print without colour")
    parser.add_argument("--markdown", action="store_true", help="print docs/commands.md")
    args = parser.parse_args()
    if args.markdown:
        sys.stdout.write(render_markdown())
        return
    width = shutil.get_terminal_size(fallback=(100, 24)).columns
    print(render(colour=wants_colour(plain=args.plain), width=min(width, 120)))


if __name__ == "__main__":
    main()
