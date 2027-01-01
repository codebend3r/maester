import type { KnipConfig } from 'knip'

/**
 * knip finds the dead code CLAUDE.md forbids: files no entry point reaches,
 * exports and types nothing imports, dependencies nothing uses. It runs as each
 * project's `dead-code` target and, over every workspace at once, as the root's,
 * so in `verify`, `affected` and the PR checks.
 * A library's run also loads the configs of the apps that use it, so the target
 * waits for the builds those configs import. Each workspace's entry points come
 * from its package.json, its test files and the plugins knip ships for vite,
 * playwright, nest, bun, expo and jest.
 */
export default {
  /**
   * The binaries package.json scripts call that no package provides: uv and uvx
   * come from the Python toolchain, pgrep from the OS.
   */
  ignoreBinaries: ['uv', 'uvx', 'pgrep'],
  workspaces: {
    '.': {
      // The build-all-apps dashboard: two scripts Bun runs by path, and the page script its index.html loads.
      entry: [
        '.claude/skills/build-all-apps/dashboard/run.ts',
        '.claude/skills/build-all-apps/dashboard/server.ts',
        '.claude/skills/build-all-apps/dashboard/page.ts',
        // The maester-verify page, made the same way.
        '.claude/skills/maester-verify/dashboard/run.ts',
        '.claude/skills/maester-verify/dashboard/page.ts',
        // A device's local job asks it for a saved pass (scripts/local_ci_app.sh).
        'tooling/ci/hasPass.ts',
      ],
    },
    scripts: {
      entry: [
        // Playwright loads it by path, when the end to end queue names it in PW_TEST_REPORTER.
        'live_pages/playwrightReporter.ts',
        // The live pages' script, which their index.html loads.
        'live_pages/web/page.ts',
      ],
    },
    'apps/raven/app': {
      /**
       * expo-router reads each route under app/ by its path, which no import
       * names; knip's Expo plugin finds index.ts and the configs itself.
       */
      entry: ['app/**/*.tsx'],
      // Installed on the Mac, not by bun: watchman for Metro, maestro for the e2e.
      ignoreBinaries: ['watchman', 'maestro'],
      /**
       * knip's Expo plugin expects expo-updates unless the config turns updates
       * off; the app ships no over-the-air updates and does not install it.
       * `@raven/audio` and `expo-file-system` are imported only through
       * `@raven/native` (its music host, its downloads' disk), but Expo autolinks a
       * native module only from the app's own dependencies.
       */
      ignoreDependencies: ['expo-updates', '@raven/audio', 'expo-file-system'],
    },
    'apps/wren/wren-app': {
      /**
       * Wren, read as the app is: its routes by path, the binaries the Mac installs, and no
       * over-the-air updates.
       */
      entry: ['app/**/*.tsx'],
      // The design handoff's theme.ts is a reference the app's own theme is built from.
      ignore: ['design/**'],
      ignoreBinaries: ['watchman', 'maestro'],
      ignoreDependencies: ['expo-updates'],
    },
    'apps/wren/wren-tv': {
      /**
       * Wren on TV, read as the device app is: its routes by path, the binaries the Mac installs,
       * no over-the-air updates, and the native modules `@raven/native` reaches, which Expo
       * autolinks only from the app's own dependencies.
       */
      entry: ['app/**/*.tsx'],
      ignoreBinaries: ['watchman', 'maestro'],
      ignoreDependencies: ['expo-updates', '@raven/audio', 'expo-file-system'],
    },
    'apps/raven/vega': {
      /**
       * Raven on Vega OS: the member holds the scripts, and `device/`, installed on its own
       * outside Bun's workspaces, is read as a workspace below.
       */
      entry: ['scripts/*.ts'],
      ignore: ['device/**'],
    },
    'apps/raven/vega/device': {
      /**
       * The Vega project: Metro bundles `src/main.ts` through the `index.js` `build:entry`
       * writes, and bun runs the suite under `e2e/`. knip's Metro plugin loads the config, which
       * fails wherever `device/` is not installed (the PR checks), so the config is read as a
       * plain entry instead.
       */
      entry: ['src/main.ts', 'e2e/**/*.test.ts', 'src/**/*.test.ts', 'metro.config.ts'],
      project: ['src/**/*.{ts,tsx}', 'e2e/**/*.ts'],
      metro: false,
    },
    'apps/raven/web': {
      /**
       * Netlify runs each function by its folder's file of the same name, and Lighthouse CI the
       * server lighthouserc.json names; no import names either.
       */
      entry: ['netlify/functions/*/*.ts', 'lighthouse/serve.ts', 'prerender/pagePreviews.ts'],
      // Its `dead-code` runs the root's knip on this workspace alone.
      ignoreBinaries: ['knip'],
    },
    'apps/wren/wren-web': {
      // Lighthouse CI runs the server lighthouserc.json names, which no import names.
      entry: ['lighthouse/serve.ts'],
      // Its `dead-code` runs the root's knip on this workspace alone.
      ignoreBinaries: ['knip'],
    },
    'apps/raven/splash': {
      // Lighthouse CI runs the server lighthouserc.json names, which no import names.
      entry: ['lighthouse/serve.ts'],
    },
    'apps/sparrow/web': {
      // Lighthouse CI runs the server lighthouserc.json names, which no import names.
      entry: ['lighthouse/serve.ts'],
    },
    'tooling/web': {
      // The web apps' Lighthouse server makes its certificate with the OS's openssl.
      ignoreBinaries: ['openssl'],
    },
    'apps/raven/desktop': {
      // Electron's main and preload bundles are entry points no import names; knip's Forge plugin finds its config.
      entry: ['src/main/main.ts', 'src/preload/preload.ts'],
    },
    'apps/wren/wren-desktop': {
      // Electron's main bundle is an entry point no import names; knip's Forge plugin finds its config.
      entry: ['src/main/main.ts'],
    },
    'apps/raven/supabase': {
      /**
       * Deno runs the Edge Functions and resolves their imports through each
       * function's deno.json, which knip does not read.
       */
      entry: ['functions/*/index.ts', 'functions/*/*.test.ts', 'e2e/*.test.ts'],
      paths: {
        '@/alert': ['functions/signup-alert/alert.ts'],
        '@/claim': ['functions/device-sign-in/claim.ts'],
        '@/env': ['functions/signup-alert/env.ts'],
        '@/http': ['functions/_shared/http.ts'],
        '@/template': ['functions/signup-alert/template.ts'],
      },
      ignoreDependencies: ['nodemailer'],
    },
    'libs/raven/core': {
      // The package's three entries: the library, and the fixture server's and fixture auth's facts its e2e suites share.
      entry: ['src/index.ts', 'src/fixtureServer.ts', 'src/fixtureAuth.ts'],
    },
    'libs/raven/wren-native': {
      // The phone's and the TV's React Native entry, the routes bun's tests load, and their screen tests' fixtures.
      entry: ['src/index.ts', 'src/headless.ts', 'src/testing.ts'],
    },
    'libs/raven/native': {
      /**
       * The package's eight entries, the apps' test fixtures among them. Its exports name them in
       * dist, and knip's default finds only src/index.ts.
       */
      entry: [
        'src/index.ts',
        'src/headless.ts',
        'src/account.ts',
        'src/polyfills.ts',
        'src/testing.ts',
        'src/testingVideo.ts',
        'src/testingAccessibility.ts',
        'src/testingAccessibilitySetup.ts',
      ],
    },
    'libs/raven/wren': {
      /**
       * The package's two entries: the library, and the fixtures Wren's two apps' tests share.
       * Its exports name them in dist, and knip's default finds only src/index.ts.
       */
      entry: ['src/index.ts', 'src/testing.ts'],
    },
    'libs/shared/desktop': {
      // The package's three entries: the main process's pieces, the Forge configs' and the tests' fake timers.
      entry: ['src/index.ts', 'src/build.ts', 'src/testing.ts'],
    },
    'libs/raven/mpv': {
      /**
       * The native build consumes both: node-addon-api is the addon's C++
       * header set, and buildAddon.ts spawns cmake-js by name.
       */
      ignoreDependencies: ['node-addon-api', 'cmake-js'],
    },
  },
} satisfies KnipConfig
