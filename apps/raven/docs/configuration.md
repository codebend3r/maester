# Configuration

Part of [Raven's README](../README.md).

| Variable                      | Default                        |                                              |
| ----------------------------- | ------------------------------ | -------------------------------------------- |
| `PORT`                        | `8484`                         |                                              |
| `HOST`                        | `0.0.0.0`                      | The address the server listens on            |
| `DATA_DIR`                    | `./data` (`/config` in Docker) | SQLite index and thumbnail cache             |
| `WEB_DIR`                     | unset (`/app/web` in Docker)   | Built web app to serve; unset in development |
| `BROWSE_ROOT`                 | `/` (`/media` in Docker)       | The folder picker never goes above this      |
| `SCAN_ON_START`               | `true`                         | Quick-scan every library on boot             |
| `RAVEN_LOG_REQUESTS`          | `false` (`true` in `bun raven:server`) | Log a line for every request: method, path (never the query, which can hold a ticket), status and milliseconds |
| `QUICK_SCAN_INTERVAL_MINUTES` | `10`                           | Check the libraries that refresh automatically but no watch hears of (a network share) this often; `0` turns the timer off. Full scans run only on demand |
| `HERO_COUNT`                  | `10`                           | The most titles Home's hero takes turns with. Read at start, so a change needs a restart |
| `PROBE_CONCURRENCY`           | `4`                            | Parallel ffprobe runs during a scan          |
| `HW_ACCEL`                    | `auto`                         | `auto`, `vaapi`, `videotoolbox` or `none`: how transcodes encode. `auto` tries VideoToolbox on a Mac and VAAPI when the render node exists, after a test encode; else libx264. Settings, Streaming can override it without a restart |
| `VAAPI_DEVICE`                | `/dev/dri/renderD128`          | The GPU's render node for VAAPI              |
| `UV_THREADPOOL_SIZE`          | `16`                           | Node's file I/O threads; scans may hold four of them, so playback never waits behind a scan |
| `THUMBNAIL_CONCURRENCY`       | `2`                            | Parallel thumbnail runs                      |
| `THUMBNAIL_WIDTH`             | `480`                          |                                              |
| `FFMPEG_TIMEOUT_SECONDS`      | `90`                           | Per ffprobe or thumbnail run                 |
| `KEYFRAME_PROBE_TIMEOUT_SECONDS` | `1800`                      | Per keyframe probe, which reads the whole file |
| `MARKER_DETECTION`            | `on`                           | Find each season's intro and credits, and each film's credits, in the background; `off` stops it whatever the admin's setting says |
| `MARKER_CONCURRENCY`          | `1`                            | Seasons or films analysed at once            |
| `MARKER_TIMEOUT_SECONDS`      | `900`                          | Per fingerprint or picture run, which decodes up to 15 minutes of a file |
| `FFMPEG_PATH`, `FFPROBE_PATH` | `ffmpeg`, `ffprobe`            |                                              |
| `TMDB_API_TOKEN`              | unset                          | TMDB's API Read Access Token or API key; unset turns metadata off |
| `METADATA_LANGUAGE`           | `en-US`                        | Language for titles and summaries            |
| `METADATA_COUNTRY`            | `US`                           | Whose content rating to show; movie dates prefer the original release |
| `OMDB_API_KEY`                | unset                          | OMDb's key, for IMDb and Metacritic scores |
| `OMDB_DAILY_LIMIT`            | `1000`                         | OMDb calls a day                             |
| `MDBLIST_API_KEY`             | unset                          | MDBList's key, for Letterboxd averages, and Metacritic scores of shows too |
| `MDBLIST_DAILY_LIMIT`         | `1000`                         | MDBList calls a day                          |
| `FANARTTV_API_KEY`            | unset                          | fanart.tv's personal key, for artist backgrounds; unset leaves fanart.tv out |
| `THEAUDIODB_API_KEY`          | TheAudioDB's free key (`123`)  | TheAudioDB's key, for artist backgrounds; a paid one lifts the 30 calls a minute |
| `ANTHROPIC_API_KEY`           | unset                          | Raven's own Anthropic key, for the [AI lookup](metadata.md) of what matching leaves; unset turns it off |
| `AI_MATCH_MODEL`              | `claude-haiku-5-5`             | The model the AI lookup asks                 |
| `AI_MATCH_EFFORT`             | `low`                          | How hard it thinks: `low`, `medium`, `high`, `xhigh` or `max` |
| `AI_DAILY_LIMIT`              | `200`                          | AI lookups a day                             |
| `TRANSCODE_CACHE_GB`          | `20`                           | GiB of tracks converted to AAC (`/api/media/:id/transcode`) kept under `DATA_DIR/transcodes`; past it the least recently served go first, swept at start and every 6 hours |
| `DEVICE_DOWNLOAD_CACHE_GB`    | `300`                          | GiB of MP4 copies made for [device downloads](playback.md#device-downloads) kept under `DATA_DIR/device-downloads`; past it the least recently served go first |
| `FRAMES_CACHE_GB`             | `20`                           | GiB of the small frames TVs show while [fast forwarding](thumbnails.md#film-strip-frames) kept under `DATA_DIR/frames`; past it the least recently used go first |
| `LOUDNESS_SCAN`               | `on`                           | Measure the loudness (EBU R128) of music tracks whose tags carry no ReplayGain, in the background, giving way to playback, for their track and album gains. A result is kept, through full scans too, until the file is replaced; `off` stops it |
| `LASTFM_API_KEY`, `LASTFM_API_SECRET` | unset                | Raven's Last.fm API account, for scrobbling; both set turn Last.fm on, either missing leaves it off. Each account links its own Last.fm, and ListenBrainz needs no server key. Never logged |
| `LIBRARY_PIN`                 | unset                          | The PIN that opens locked libraries          |
| `LIBRARY_PIN_TRIES`           | `5`                            | Wrong PINs in a row before unlocking pauses for 4 hours, in every browser and app, a restart included; at least 1 |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `RAVEN_WEB_URL` | unset | All three valid turn [accounts](accounts.md) on (`ready`). Origins; HTTPS except on loopback; the key is a publishable one, never a service-role key. None set is `off`; some set is `unavailable`. `RAVEN_WEB_URL` is also the site whose function checks [Remote access](remote-access.md) from outside |
| `WREN_WEB_URL` | unset | Wren's web app, an origin (`https://wren.maester.tv`): a Wren TV's or tablet's QR code opens its `/link`. Unset, it opens `RAVEN_WEB_URL`'s |
| `RAVEN_ACCOUNTS`              | unset                          | Exactly `off`, with the three above unset, reopens a server that once enforced accounts to anonymous viewers. A security rollback; it logs a warning on every start |
| `RAVEN_ADMIN_EMAIL`           | `admin@maester.tv`             | The address a suspended account is told to email; one that is not an address falls back to the default, with a warning |
| `ADMIN_PASSWORD`              | unset                          | Turns the [admin lock](admin-lock.md) off on a server without accounts; 10 characters or more, mixing cases, a digit and a symbol. Unset or weaker, the lock stays on. With accounts `ready` it does nothing |
| `RAVEN_MEDIA_ORIGINS`         | unset                          | Where the browser may fetch media from, best first: `kind:url` entries, comma separated, `kind` being `lan` or `public`. https only, with no path; `http` is for `localhost`. Settings' [Remote access](remote-access.md) adds its public origin after these. On a server without accounts it needs `RAVEN_MEDIA_SECRET` |
| `RAVEN_WEB_ORIGINS`           | unset                          | Web app origins allowed to call Raven cross-origin: the media routes, and the JSON API with a Bearer (never credentials). One `*` is allowed, in the first hostname label only, anywhere in it, standing for one or more characters other than a dot (`https://preview-*.maester.tv`); `http` is for `localhost` |
| `RAVEN_MEDIA_SECRET`          | unset                          | Signs the media tickets of a server without accounts: 32 random bytes or more, base64. Rotating it ends every ticket. With accounts `ready` it signs nothing, opens nothing and is not warned about |
| `RAVEN_PROXY_SECRET`          | unset                          | The secret Netlify's signed `/api` proxy and the [Remote access](remote-access.md) check share with Raven: 32 characters or more, shorter counts as unset. Without it every Netlify visitor counts as Netlify's address and no reachability check is made |
| `RAVEN_SCAN_API_KEY`          | unset                          | The key the arrs' nightly job starts a full scan of every library with (`POST /api/scans/nightly`): 32 characters or more, shorter counts as unset. Unset, the route refuses everyone |
| `RAVEN_TRUSTED_PROXIES`       | unset                          | The proxies whose `X-Forwarded-For` Raven believes, comma separated addresses or CIDR ranges; a malformed entry stops the server. Unset, Raven believes no header |
| `RAVEN_DEPLOY_SLOT`           | unset                          | `blue` or `green`, set by `docker-compose.vhagar.yml` for a [release without downtime](vhagar.md#releases-without-downtime); unset, the server runs alone |
| `SECRETS_DIR`                 | `/run/secrets`                 | The folder whose files, one per variable, are laid over the environment at start (see [Secrets](vhagar.md#secrets)) |
| `SONARR_VERMITHOR_URL`, `SONARR_VERMITHOR_API_KEY`, `RADARR_VERMITHOR_URL`, `RADARR_VERMITHOR_API_KEY` | unset | The Sonarr and Radarr that requested shows and movies go to; a kind without both is not requested |
| `REQUEST_MOVIE_FOLDER`, `REQUEST_SHOW_FOLDER` | `/Meleys/Movies`, `/Vermithor/TV` | The folder whose letter folders a requested movie or show is added under |
| `REQUEST_QUALITY_PROFILE`     | `HD-1080p`                     | The quality profile a requested title is added with, by name |
| `REQUEST_DAILY_LIMIT`         | `10`                           | Requests an account may make in 24 hours; the owner is not held to it, and may give a member a limit of their own in Settings |
