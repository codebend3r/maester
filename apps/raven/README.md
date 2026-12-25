<picture>
  <source media="(prefers-color-scheme: dark)" srcset="web/public/brand/raven-mark-on-dark.svg">
  <img src="web/public/brand/raven-mark-on-light.svg" alt="" width="88">
</picture>

# Raven

A light, self-hosted video library and player. Point it at folders of videos; it indexes them, makes a thumbnail for each, and plays them in the browser straight from disk, converting on the fly only what the browser cannot play.

Raven is the `apps/raven/` folder of an Nx workspace; the [root README](../../README.md) covers the workspace. Beside the web app there is Raven for Mac and Windows, and a device app for iPhone, iPad, Apple TV, Android TV and Android phones.

## Run it

With Docker, from `apps/raven/` ([Run it with Docker](docs/docker.md) has the detail):

1. Mount each media folder read-only under `/media` in `docker-compose.yml`.
2. Copy `.env.example` to `.env` and set `ADMIN_PASSWORD`, and `TMDB_API_TOKEN` for posters and details.
3. `docker compose up -d --build`
4. Open `http://<host>:8484`, turn the admin lock off at the foot of **Settings**, and choose **Add library**.

In development, from the repo root ([Develop](docs/development.md) has the rest):

```bash
bun install
bun dev:raven   # server on :8484 and Vite on :5175, proxying /api
```

## Topics

Each topic has a file of its own in [`docs/`](docs).

### Running a server

| Topic | What it covers |
| --- | --- |
| [Run it with Docker](docs/docker.md) | The compose file, the data folder, and moving over from weirwood |
| [Configuration](docs/configuration.md) | Every environment variable and its default |
| [Accounts](docs/accounts.md) | Supabase sign-in: the `off`, `unavailable` and `ready` states, what `ready` enforces, the account routes and screens |
| [Admin lock](docs/admin-lock.md) | How a server without accounts keeps management to its admin |
| [Running on Vhagar](docs/vhagar.md) | The NAS deploy: the update task, releases without downtime, secrets, rollbacks |
| [Remote access](docs/remote-access.md) | Reaching Raven from the internet: DDNS, the reverse proxy, the port forward, rate limits |
| [On Netlify](docs/netlify.md) | The web app on Netlify: the `/api` proxy, the control plane and the media plane, the Image CDN |
| [Several servers](docs/servers.md) | An account's list of servers, pins, and what does not cross origins |

### Using it

| Topic | What it covers |
| --- | --- |
| [Playback](docs/playback.md) | Direct play, remux and transcode, HLS for native players, device downloads, audio tracks, subtitles and the keyboard |
| [Which app plays which video](docs/video-support.md) | Codecs, bit depths and HDR formats, app by app |
| [Home and search](docs/home-and-search.md) | The hero, curating it, Home's rows and the search |
| [Libraries](docs/libraries.md) | Library settings, scanning and views, tabs, history, marking watched, favourites and deleting |
| [Music albums](docs/music.md) | How album folders, artwork, release dates and sorts work |
| [Metadata](docs/metadata.md) | TMDB matching, pictures, Fix match, the AI lookup, scores (TMDB, IMDb, Metacritic, Letterboxd), scans, reviews and people |
| [Thumbnails](docs/thumbnails.md) | How each video's thumbnail and its film strip frames are made, and what they cost |
| [Streams](docs/streams.md) | The live list of what the server is sending |

### The apps

| Topic | What it covers |
| --- | --- |
| [Raven for Mac and Windows](docs/desktop.md) | Installing, using, downloads, diagnostics, updates, building and releasing the desktop app |
| [Raven on phones, tablets and TVs](docs/device-app.md) | Installing the device app on iPhone, iPad, Apple TV and Android TV, its servers and its end to end tests |

### Working on it

| Topic | What it covers |
| --- | --- |
| [Develop](docs/development.md) | The dev commands, running against another server, and the layout of the code |
| [End to end coverage](docs/e2e-coverage.md) | Which features each app's end to end suite covers, and the gaps |
| [Not there yet](docs/not-there-yet.md) | Known limits |

This product uses the TMDB API but is not endorsed or certified by TMDB.
