# Develop

Part of [Raven's README](../README.md).

From the repo root:

```bash
bun install
bun dev:raven   # shared player build watcher, server on :8484 (watch mode, no scan on start) and Vite on :5175, proxying /api
bun dev:raven:prod   # same, but no local server: Vite proxies /api to the Netlify site, which proxies it to Vhagar's public origin (a terminal without macOS Local Network access cannot reach the LAN one), so it reads and writes the production database
bun dev:raven:vhagar   # same, but Vite proxies /api straight to Vhagar over the home network (its QuickConnect address), playing from it without Netlify
bun dev:raven:db   # stop the local server first: replaces data/raven.db with a copy of Vhagar's (old one kept in data/backups), rewrites media paths to /Volumes and refreshes posters and thumbnails
bun verify         # spellcheck, one command per script, dead code and dead CSS, lint (gale for the SCSS), format check, typecheck, tests, screen tests, build, Lighthouse and axe for every project
```

The dev server reads `apps/raven/.env`, the file the compose file reads, so `LIBRARY_PIN`, `ADMIN_PASSWORD` and the metadata keys work the same in development. Restart it after changing the file.

To run the web app against another Raven, Vhagar's for one, without copying its database, set `RAVEN_DEV_API_ORIGIN` and start Vite alone:

```bash
RAVEN_DEV_API_ORIGIN=http://192.168.50.6:8484 bunx nx run @raven/web:dev
```

Vite then proxies `/api` there instead of to `http://localhost:8484`. It takes an http or https origin with no path. Set in the shell, it wins; set in `apps/raven/.env`, editing the line restarts Vite onto the new backend, and removing it goes back to the local server. Everything the page does lands on that Raven: watched marks, progress, favourites and, with its admin lock off, edits and deletes. Video streams through the proxy too, unless that Raven's `RAVEN_WEB_ORIGINS` lists Vite's origin.

`/design` shows the logo in each of its versions, the palette, every token, how each HTML element is drawn and every shared component. It is not in the side menu. Element styles live in `libs/raven/ui/src/styles/elements.scss`, written in `:where()` so a component's own class always wins. The logo's files are in `apps/raven/web/public/brand`, and the favicons beside them in `public`.

The player is built from `libs/raven/ui`, not copied into the web app. Both clients import its built exports and `@raven/ui/styles.css`. Its [library README](../../../libs/raven/ui/README.md) documents peers, exports and tests. `dev:raven` also watches the library bundle.

Run a single target through Nx: `bunx nx run @raven/server:test`, `bunx nx run @raven/web:typecheck`, `bunx nx show project @raven/server`.

The server and core tests need `ffmpeg` and `ffprobe` on the PATH: the end-to-end suite encodes real clips and drives the API against them.


## Layout

```
apps/raven/
  server/        @raven/server: NestJS on Fastify: SQLite index, scanner, ffprobe, thumbnails,
                 range-request file serving, tracks, subtitles and converted streams, and
                 metadata: the TMDB client, matching, the image cache and the item routes
  web/           @raven/web: React 19 + Vite: libraries, the grid, list, tiles and groups, history,
                 movie pages and Fix match, the browser player host, the /design page
  desktop/       @raven/desktop: Raven, the Electron app: main process (the web host that
                 serves @raven/web, grants, the player service over libmpv, downloads, logs,
                 updates), preload, packaging (src/build), e2e. Its pages are web's src/desktop.
  app/           @raven/app: Raven app, the Expo app on react-native-tvos for iPhone, iPad, Apple TV,
                 Android TV and Android phones: routes, screens, layouts per platform, the player, e2e flows
  vega/          @raven/vega: Raven on Fire TV's Vega OS (its own notes in vega/CLAUDE.md)
  splash/        @raven/splash: maester.tv, Maester's home and the pages for Raven and Wren
  supabase/      @raven/supabase: Supabase Auth configuration, migrations, seed and database tests
  docs/          a file per topic, linked from the README: accounts, playback, libraries, metadata,
                 deploys, the apps, which app plays which video, end to end coverage app by app
  Dockerfile, Dockerfile.dockerignore, docker-compose.yml, docker-compose.vhagar.yml,
                 vhagar-update.sh, vhagar-proxy.conf, netlify-build.sh, netlify-ignore.sh, .env.example
libs/raven/
  ui/            @raven/ui: shared React player, HTML engine, buttons, icons and styles.
  mpv/           @raven/mpv: the N-API addon over our pinned libmpv build, its macOS video surface
                 and the typed async wrapper; libmpv and the addon are built in CI.
  core/          @raven/core: API types and guards, the typed API client, the direct-play check,
                 reading names, formatting. No DOM or Node APIs, so a React Native app can use
                 it unchanged.
  native/        @raven/native: sign-in and media access on React Native, shared with Wren
  audio/         @raven/audio: the Expo module for music on phones and tablets
  keys/          @raven/keys: the hardware keyboard's player keys on iPhone and iPad
  top-shelf/     @raven/top-shelf: the Apple TV's Top Shelf for Raven and Wren
  wren/, wren-native/  Wren's shared words, models and React Native pieces
```

Raven app imports `@raven/core` and `@raven/ui/headless` and answers the direct-play check from its own tables, one for AVPlayer on Apple devices and one for ExoPlayer on Android TV, since React Native has no `canPlayType`.
