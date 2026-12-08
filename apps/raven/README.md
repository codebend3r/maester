<picture>
  <source media="(prefers-color-scheme: dark)" srcset="web/public/brand/raven-mark-on-dark.svg">
  <img src="web/public/brand/raven-mark-on-light.svg" alt="" width="88">
</picture>

# raven

A light, self-hosted video library and player. Point it at folders of videos; it indexes them, makes a thumbnail for each, and plays them in the browser straight from disk, converting on the fly only what the browser cannot play.

raven is the `apps/raven/` folder of an Nx workspace; the [root README](../../README.md) covers the workspace.

## Accounts

Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `RAVEN_WEB_URL` in `apps/raven/.env` and raven runs with accounts `ready`. Both URLs are origins, with HTTPS required except on loopback. No service-role key is used or accepted. Compose already passes the product env file to the server. For a local stack, use `http://127.0.0.1:54321`, the local publishable key and `http://localhost:5175`. See the [database runbook](supabase/README.md) for setup, owner bootstrap and the cutover steps.

A suspended account sees a banner across every app asking it to email the admin. The address is `RAVEN_ADMIN_EMAIL`, which `GET /api/auth/config` hands every client as `adminEmail`; unset, empty or not an email address (which logs a warning at start), it is `admin@maester.tv`, and a client talking to an older server that sends none shows that default too.

With none of the three set, raven runs `off`: open to anyone who reaches it, with the [admin lock](#admin-lock) and the per-browser PIN, exactly as before accounts. With only some set, or set badly, it runs `unavailable`.

| State | When | What the server does |
|---|---|---|
| `off` | No Supabase settings, and no record that this server ever enforced accounts (or `RAVEN_ACCOUNTS=off`) | Open, with the admin lock and the browser's PIN as before. The account routes answer `503` |
| `unavailable` | Partial or invalid Supabase settings; or a server that once ran `ready` has lost them | Answers `503` everywhere except `/api/health`, `/api/auth/config` and `/api/media-origins/ping`. It never falls back to open by itself |
| `ready` | All three set and valid | Every route needs an approved account except the three above and `GET /api/me`, which answers any account its own status |

The first `ready` start writes `accounts.enforcedAt` into the database. From then on a start whose Supabase settings are gone is `unavailable`, not `off`, so a lost env file locks the library instead of opening it. Only `RAVEN_ACCOUNTS=off` (with the three settings unset) forgets the record and reopens raven to anonymous viewers; it is an explicit security decision, logs a warning on every start while it is set, and is a conflict (`unavailable`) if the three settings are still there.

### What `ready` enforces

- **Default deny.** Every route is held to an approved account unless its handler is marked `@OpenToAnyone()`. Anonymous callers get `401 signed_out`, an unverified, pending or removed account `403` (`pending` or `revoked`), a member on a management route `403 not_owner`, and a Supabase or key-set outage `503 unavailable`. Nothing fails open. Every protected response carries `Vary: authorization, cookie` and is never `public`; refusals are `no-store`. The route inventory is pinned by a test, so a new route is approved-only until someone says otherwise.
- **Who manages.** Management is the owner's: adding, editing, deleting, scanning, refreshing and matching libraries, metadata and images, the folder browser, Playback and Display settings, Streams, deleting a video, file paths, the hero's curation, Remote Access, bug reports, everyone's play history and requests, and the Users screen (54 routes). Approved members browse, play, favourite and mark watched. `ADMIN_PASSWORD` authorizes nothing, and `/api/admin*` answers `404`.
- **Bearer and cookie.** Bearer wins. Only `GET` and `HEAD` may use the `maester-auth` cookie, so a cookie alone never writes.
- **The PIN.** Only the owner unlocks locked libraries. A member never sees one: it is not listed and its routes answer `404`, and a member's unlock is `403 not_owner`. The `raven_unlock` cookie names the account that entered the PIN, so another account on the same browser inherits nothing.
- **Playback tickets.** The web and Raven play with opaque account tickets (`POST /api/auth/media/:id/ticket`, or `GET /api/media/:id/ticket` with Bearer). A ticket is bound to one account and one title and lasts at most five minutes and never past the issuing JWT. Every `file`, `stream`, `subtitles` and range request redeems it afresh and checks current approval, so a removed account's ticket gets `403`. A library locked after a member's ticket was minted refuses it at once. An owner's ticket carries the PIN unlock the owner had when it was minted and is honoured only while the caller can still manage. When the owner locks the PIN again (**Lock**, on any device) or that unlock lapses, the passes below and HLS sessions opened past it on a locked library end at once, a range of that file still being sent is cut, and the owner's live tickets give the unlock back: the next request is refused as one without the unlock would be (a ticket's `file` answers `423` while the ticket lives, then `401`, and an HLS session `404`), and the player opens the title again and meets the lock. A pass on a library that is not locked plays on without the unlock, so locking that library later holds it too. A ticket URL is a capability for one title for up to five minutes: it keeps working if the owner signs out, until the account is removed or it expires. Once a ticket has opened its title's `file`, though, it goes on opening that file, and nothing else, past its five minutes, since a native player keeps the address it opened and asks it for ranges as it plays: the pass lasts 12 hours from that first open, is rechecked as an open stream is, is held in memory only (at most 8 per account and 256 in all, the least recently used going first) and is gone after a restart. However it ends, a range still being sent on it is cut, its file then answers `401`, and the player mints a new ticket. A ticket that never opened its file expires as before. Under `ready` a legacy `RAVEN_MEDIA_SECRET` ticket (`?t=`) opens nothing, the owner included, on no HLS route either. An HLS master opened with a ticket hands its session a capability of its own for its playlists, init and segments, which lives as long as the session (see [HLS for native players](#hls-for-native-players)).
- **Open streams.** Server-sent events, open `file` and `stream` responses, HLS sessions opened with an account ticket and the passes tickets earn on `file` are rechecked every 60 seconds and ended when the account loses access or when the newest token the server has seen for it expires. A client that keeps calling the API keeps its stream; a quiet one loses it at that token's expiry and resumes by range with a new ticket. If Supabase is briefly unreachable at a recheck, a stream that was already authorized stays open until the last known token expires, while a removal ends it at once and so does an integrity failure (an account mismatch, or more than one or malformed membership rows).
- **Membership lookups.** Concurrent requests for one token share one `current_membership` lookup, and an answer is reused for 5 seconds. A status change made through the Users screen drops that account's cached answer, so removal through raven bites on the next request; a change made straight in the database takes up to 5 seconds. A page of 300 posters makes one lookup per token every 5 seconds, not 300.
- **Viewing is per account.** Each account has its own resume spots, plays, history, watched marks and favourites, for videos and for shows and seasons; one account never sees another's, on any route, in a listing or on a title's page. The first time the approved owner makes a request after a server starts with accounts `ready`, everything recorded before accounts (including what members played between enforcement and this change, which raven never recorded an author for) moves to the owner in one transaction, and the server logs only how many plays, resume spots and favourites moved. Until then members see empty lists. If that transaction fails, it is rolled back whole and tried again at most once per request and no sooner than a minute after the last try, and the log gives only the SQLite error code. Removing an account keeps its history for its return: approve it again and its progress and favourites are back. A server without accounts (`off`) keeps one shared viewer, as before; once an owner has been adopted that viewer is the owner's, so a rollback with `RAVEN_ACCOUNTS=off` shows anonymous viewers the owner's history and writes to it, and `ready` again finds it intact. Under `ready` or `unavailable` an unbound request stays on the server's old shared set, which no account can read. If the owner's account is ever replaced, the old owner keeps their rows and the new owner starts empty. Library view settings (sort, view, grouping, pin) and the playback and display settings are still one set for everyone; only the owner changes the rest. There is no down migration, so back up the data folder before the first deploy of this version.

### Account routes

| Endpoint | Access |
|---|---|
| `GET /api/auth/config` | Public, safe connection settings only; `off`, `unavailable` or `ready`, the server's id, and the address a suspended account is told to email (`adminEmail`) |
| `GET /api/me` | Any account session; pending and removed accounts see their own status |
| `GET /api/auth/members?pageSize=100&pageOffset=0` | Owner only |
| `POST /api/auth/members/:id/status` | Owner with Bearer; body `{"status":"approved"}` or `{"status":"revoked"}` |
| `POST /api/auth/media/:id/ticket` | Approved account with Bearer, plus the library and PIN visibility rules |

Missing identity returns `401`, pending, removed or non-owner access `403`, infrastructure failure `503`. JWTs are verified against the project's JWKS (ES256 only; the wrong issuer, audience or algorithm is `401`), and membership is read from the database, never from a JWT claim. Account JWTs, refresh tokens and tickets never belong in logs.

Browser sessions use a fixed host-only `maester-auth` cookie, including chunked and base64url values. The API client can take a synchronous `accessToken` callback, but never sends it to explicit media or subtitle URLs. Account tickets are random, kept only in server memory, capped globally and per account, and gone after a restart.

Raven mints a fresh ticket before each ticket expires, and again after a refused one, with the session the page has renewed, so seeks and subtitle requests past the five minutes keep working; its end-to-end tests cover many ticket lives and a session refresh. A download the server cuts at its account's token expiry resumes by range with a new ticket. Do not assume these five-minute tickets behave like the legacy six-hour ones in any other client. Older Raven builds, which know nothing of accounts, lose access to a `ready` server.

### Accounts in the web app

The web app asks `GET /api/auth/config` once and acts on the answer. With `off`, raven is exactly as before: no gate and no link to any account screen. With `unavailable`, the account screens show a notice and every other page shows **raven is temporarily unavailable** with **Try again**, since the server answers nothing else. Only with `ready` does the web app gate itself: a signed out visitor goes to sign in and comes back to the page they asked for (the return path is a same-origin path, never a URL), and an account that is pending or removed is held on the pending screen with no library data or shell. On a `ready` server the server enforces the same rule on every route, so the web app's door is for the visitor's benefit and the server is the lock. An owner sees the management screens; a member sees none of them, and the web app makes no `/api/admin` request.

| Route | What |
|---|---|
| `/sign-in` | Email and password, with links to sign up and forgot password |
| `/sign-up` | Email, password twice, and a note on email verification and manual approval; a new and an already registered address look the same |
| `/check-email` | Names the address and resends the email, then waits 60 seconds |
| `/auth/confirm` | Where the email links land: removes `token_hash` from the URL, then spends it once with `verifyOtp` for `type=email` or `type=recovery`. An expired or used link says so and offers a new one |
| `/forgot-password` | Asks for an email and gives the same answer for every address |
| `/reset-password` | Opens only for a session a recovery link made; sets the new password |
| `/pending` | "Waiting for approval" or "Your access was removed", with **Check again** and **Sign out** |

The session lives in the `maester-auth` cookie and is sent as a Bearer token on every `/api` call; a refused call refreshes the session and repeats once. Signing out, or a different account signing in, empties the cached queries, the PIN prompt and the selection.

**Settings, Account** shows the signed-in email and access, with **Sign out**. **Settings, Users** is the owner's: Pending, Approved and Removed tabs, with **Approve** and **Remove access** (which asks first) on each row. The owner's own row has no buttons.

## Run it with Docker

1. Edit the volumes in `apps/raven/docker-compose.yml` so each media folder is mounted read-only under `/media`.
2. Copy `.env.example` to `.env` beside the compose file and set `ADMIN_PASSWORD`: adding a library, like anything else that changes raven, needs the [admin lock](#admin-lock) off, and only the password turns it off. For posters and details in Movies libraries, set `TMDB_API_TOKEN` too (see [Metadata](#metadata)); without it raven works as before.
3. From `apps/raven/`, `docker compose up -d --build`. The image builds from the repo root, where the workspace's `bun.lock` lives.
4. Open `http://<host>:8484`, turn the admin lock off at the foot of **Settings** with that password, choose **Add library**, and pick folders under `/media` with the folder browser.

Deleting a video from the app removes the file, so leave `:ro` off any mount where that should work. On a read-only mount the app keeps the video and says why. Deleting needs the [admin lock](#admin-lock) off, which needs `ADMIN_PASSWORD` in `.env`.

The index and thumbnails live in `./data` (mounted at `/config`). The image runs as the unprivileged `node` user (1000:1000); on a Synology, set `user:` in the compose file to the owner of `./data`.

### Running on Vhagar

raven runs on Vhagar, the NAS with an Intel GPU, from `docker-compose.vhagar.yml`, which lives there as `/volume1/docker/raven/docker-compose.yml`. Every NAS's share is mounted read-write under `/media/<nas>`: Vhagar's own share directly, the other five through the cifs mounts Vhagar already has of them in `/volume1/Vhagar/`. Each share also holds folders for the others, so pick a library's folders inside one share rather than a whole share.

Merges to `main` deploy themselves:

1. The main smoke test builds the image with the merge's build version (`X.Y.Z.N`, the tag it gets), checks `/api/health`, and pushes it to `ghcr.io/codebend3r/raven` as `latest`, as the version and as the commit. Every merge publishes, even one that left raven's code alone, since the version it carries is the one raven's side menu shows.
2. On Vhagar, DSM's Task Scheduler runs `vhagar-update.sh` (there as `update.sh`) as root every five minutes. It pulls `latest`, and when that is not the image the live instance runs, copies the index to `backups/<time>/` with sqlite3's online backup (the last five are kept) and releases it with no downtime (below). It writes what it did to `update.log`.

Nothing on Vhagar takes instructions from GitHub, and GitHub holds no NAS credentials: Vhagar only pulls a public image.

To set the task up, in DSM: **Control Panel → Task Scheduler → Create → Scheduled Task → User-defined script**. Name it `raven update` and run it as `root`; on **Schedule**, run daily, every 5 minutes, from 00:00 to a last run time of 23:55 (left at 00:00, it runs only just after midnight); on **Task Settings**, the script is `bash /volume1/docker/raven/update.sh`. DSM asks for your password, as it does for every task that runs as root.

#### Releases without downtime

raven runs on Vhagar as two instances of the image, `raven-blue` and `raven-green`, behind a small nginx, `raven-proxy`, which owns port 8484 (`vhagar-proxy.conf`, there as `proxy.conf`). `live.conf` beside it names the live slot, and every new request goes there. A release never stops what someone is watching or hearing:

1. `update.sh` starts the new image in the slot that is not live and waits for its `/api/health`. A build that never answers is stopped again and the live slot carries on.
2. It names the new slot in `live.conf` and reloads nginx. Old workers finish the requests they carry; new ones send new work to the new slot.
3. It writes `data/draining/<slot>` for the old slot (`Draining`, `server/src/deploy/draining.ts`). The old instance ends its event streams, whose clients reconnect through the proxy to the new one, and stops starting work of its own (the boot's steps, watches and quick scans, the daily sweep, loudness, scrobbles), so the two never do it twice.
4. It keeps answering whatever only it holds in memory. Every account ticket, HLS capability and HLS session id an instance mints starts with its slot's mark (`B` or `G`, `markedBySlot` in `server/src/deploy/deploySlot.ts`, set by `RAVEN_DEPLOY_SLOT`), and the proxy sends a request carrying one back to that slot. So a film or a song that started before the release plays on from the instance it started on. Each slot keeps its HLS folder apart (`data/hls/<slot>`), so the new one never clears the other's.
5. Once nothing has reached the old slot for a quarter of an hour (no connection from the proxy, counted every 30 s), or after 12 hours, an account pass's life, `update.sh` stops it. A ticket of its used after that meets the live slot through the proxy's fallback, which refuses a ticket it never minted, and the player mints a new one, as after a restart.

A run cut short mid-drain (a reboot) finishes the drain on its next run. A live slot that is not running (a start that failed because a share's mount did not answer, a container stopped by hand) is started again by the next run, within five minutes. The first run on a box that still has the single `raven` container moves it to the pair: that once, the port changes hands between the old container and the proxy. To set it up, copy `docker-compose.vhagar.yml`, `vhagar-update.sh` and `vhagar-proxy.conf` to `/volume1/docker/raven/` as `docker-compose.yml`, `update.sh` and `proxy.conf`, and run `update.sh`. A box whose `raven_default` network was made before the compose file fixed its subnet stops the single container and removes that network first (`docker rm -f raven`, `docker network rm raven_default`), since the slots' addresses must lie in it.

A migration runs as the new instance starts, while the old one still serves on the schema it knew, so a migration must leave the tables the previous release reads working: add columns and tables, and remove what the previous release reads only in a later release.

#### Secrets

Container Manager and `docker inspect` show every environment variable a container has, and each ffmpeg raven starts inherits them, so a key or password never goes in `.env` on a NAS. It goes in `/volume1/docker/raven/secrets/`, one file per variable, named after it and holding only its value: `secrets/ADMIN_PASSWORD`, `secrets/TMDB_API_TOKEN`. The compose file binds the folder read-only at `/run/secrets`, and the server lays each file over the variable of its name as it starts (`withSecretFiles` in `@shared/server`; `SECRETS_DIR` moves the folder), without putting it in its environment. `update.sh` makes the folder, owned by `crivas` and closed to everyone else; keep each file `600`. A folder or file raven cannot read stops it from starting.

The secrets are `ADMIN_PASSWORD`, `LIBRARY_PIN`, `RAVEN_PROXY_SECRET`, `RAVEN_MEDIA_SECRET`, `ANTHROPIC_API_KEY`, `TMDB_API_TOKEN`, `OMDB_API_KEY`, `MDBLIST_API_KEY`, `FANARTTV_API_KEY`, `THEAUDIODB_API_KEY`, `LASTFM_API_KEY`, `LASTFM_API_SECRET` and each `SONARR_*_API_KEY` and `RADARR_*_API_KEY`. What is not secret (origins, limits, languages, the Supabase URL and its publishable key) stays in `.env`, where it is easy to read.

To go back to an earlier build, set `image:` (in the compose file's `x-raven` block) to `ghcr.io/codebend3r/raven:<commit>` and run `update.sh`, which releases it as it would a new one; put `latest` back to follow `main` again. A backup's files go back into `data/` with both slots stopped.

Without GitHub, the image can still be built on a Mac and loaded on Vhagar. Vhagar's docker has no buildx, which the Dockerfile needs. From the repo root:

```bash
docker buildx build --builder desktop-linux --platform linux/amd64 -f apps/raven/Dockerfile -t ghcr.io/codebend3r/raven:latest --load .
docker save ghcr.io/codebend3r/raven:latest | gzip -1 | ssh vhagar 'cat > /volume1/docker/raven/raven-image.tar.gz'
```

Then, on Vhagar, `sudo docker load -i /volume1/docker/raven/raven-image.tar.gz` and `sudo docker compose up -d` in `/volume1/docker/raven/`. Pause the task first, or its next run puts `latest` from GHCR back.

### Remote access

raven reaches the internet the way Plex does: the router forwards one public port to the NAS, DSM's reverse proxy terminates TLS for a hostname that follows the WAN address, and raven checks from outside whether it answers. The design is `docs/superpowers/specs/2026-11-04-raven-remote-access-design.md`.

On a server without accounts, anyone with the address can browse and play every library that is not locked. With [accounts](#accounts) `ready`, nobody can without an approved account, which is the safer way to go public. Without them, set `ADMIN_PASSWORD` first: the [admin lock](#admin-lock) is what keeps them from changing anything, and without the password it also stays on for you. Make `LIBRARY_PIN` long, too: five wrong tries a minute still lets a stranger make 7,200 a day, enough to run through a four-digit PIN in under two days.

1. **DDNS.** In DSM, Control Panel, External Access, DDNS, add a Synology hostname (`<name>.synology.me`). DSM keeps it on the WAN address as that changes.
2. **Certificate.** Control Panel, Security, Certificate, Add, Let's Encrypt, for that hostname. DSM renews it; for a `synology.me` name no port 80 is needed.
3. **Reverse proxy.** Control Panel, Login Portal, Advanced, Reverse Proxy, Create: source HTTPS, the hostname, a dedicated port (`8443`, say); destination HTTP, `localhost`, `8484`. Under Custom Header add `X-Forwarded-For` as `$proxy_add_x_forwarded_for`, so raven sees who is at home and who is away (raven believes it only from the proxies `RAVEN_TRUSTED_PROXIES` names: `docker-compose.vhagar.yml` pins the network and names its gateway and the front proxy), and under Advanced Settings raise the proxy read timeout to `3600`, so the event stream and long videos are not cut. Give the rule the certificate in Certificate, Settings.
4. **Port forward.** On the router, forward TCP on the public port to the NAS's LAN address and the rule's port. Forward nothing else: never `8484`, never DSM's `5000` or `5001`.
5. **raven.** In Admin, Remote Access: tick Enable, enter the hostname and the public port (and the private port if the router forwards to a different one), the upload speed and the remote limit, and Apply. raven asks the web app's Netlify function (`RAVEN_WEB_URL` + `/remote-access/check`) to fetch it from outside, and the status line says "Fully accessible outside your network" or what went wrong. raven signs the ask with `RAVEN_PROXY_SECRET`, and the function, holding the same secret, refuses any check raven did not sign; without `RAVEN_WEB_URL` and `RAVEN_PROXY_SECRET` on the server no check is made and the status line says so.
6. **Netlify.** The site proxies `/api` to Raven's default server, `DEFAULT_SERVER_ORIGIN` in `libs/raven/core/src/desktop/webHost.ts` (`https://raven-player.synology.me:8443`), which `netlify.toml`'s `/api` rule names too. For another hostname, change both (a test fails when they differ) and redeploy (see [On Netlify](#on-netlify)).

While Remote Access is enabled and configured, raven lists the public origin among its media origins, after `RAVEN_MEDIA_ORIGINS`, so every app away from home plays from it. A transcode for a viewer away from home is held to the lower of the remote limit and the upload speed, by raven itself, whatever size the player asked for. As with Plex, a player away from home (the web, Raven and the device app) starts a file over the limit as a transcode instead of the original, and raven makes it at that size; a viewer at home, and a file under it, play as before. Whether a request is from home is read off the socket, and behind a proxy `RAVEN_TRUSTED_PROXIES` names off `X-Forwarded-For`, walked from the right past the trusted proxies to the client. A private socket raven does not trust that forwards the header is taken for the internet.

raven limits how often each address on the internet may call it: 1,200 requests a minute for ordinary routes, 3,000 for video and music bytes (counted per request, never per byte, so watching, seeking and several viewers behind one router never come near it), and 120 for the routes that check or hand out a secret (the PIN, the admin password, the remote-access check and media tickets), with 30 of those a minute for each signed-in account, so one person behind a shared address cannot use up everyone else's. Past a limit raven answers 429 with `Retry-After`. Devices on the home network are limited only on the routes that check or hand out a secret. Behind a proxy `RAVEN_TRUSTED_PROXIES` names raven counts the address that proxy appends to `X-Forwarded-For`, so a client cannot dodge the limit by writing that header itself; behind a proxy it does not name, everyone counts as that proxy. Everyone using the Netlify-hosted web app reaches raven through Netlify's own addresses, so Netlify signs each request it passes on (`signed` in `netlify.toml`) and raven, holding the same `RAVEN_PROXY_SECRET`, counts each visitor by the address Netlify gives for them in `x-nf-client-connection-ip`; without the secret on both sides they share Netlify's budget. The counts live in memory and reset when raven restarts.

To take raven off the internet, untick Enable and remove the port forward.

### On Netlify

The web app can also be served from Netlify, with `/api` proxied to raven's public origin ([Remote access](#remote-access)), so a page there works as it does on Vhagar, the admin lock included: the browser only ever talks to Netlify, so their cookies stay first party.

1. Create a site from the GitHub repo. Leave the base directory empty, the repo root, and set the package directory to `apps/raven/web`. Its `netlify.toml` holds the build command, the publish folder, Bun's version and the single-page app's fallback.
2. raven's public origin is Raven's default server, core's `DEFAULT_SERVER_ORIGIN`: the build and the pictures function read it there, and `netlify.toml` proxies `/api` to the same origin (a test checks the two match), so no environment variable names it. In the site's environment variables, set `RAVEN_PROXY_SECRET` (32 characters or more, scoped to Runtime), which signs the `/api` proxy and checks raven's signature on a reachability check; set the same value in Vhagar's `.env`.
3. Every push to `main` is a production deploy, a `Release vX.Y.Z` commit included: `netlify.toml`'s `ignore` command, `netlify-ignore.sh`, lets every production build through. `netlify-build.sh` fetches the tags and bakes the version into the build: the tag on `main`'s head when it has one (a `Release vX.Y.Z` commit arrives with its tag), or else the build number CI is about to tag the merge with, `X.Y.Z.N` (`scripts/bump_version.sh --print build`). Each successful production deploy costs Netlify credits. Deploy previews are free and keep building for every pull request, except when nothing the site bundles changed since the last build: the app, `@raven/core`, `@raven/ui`, `@shared/http`, the build scripts, the root `package.json`, `bun.lock`, `nx.json`, `tsconfig.base.json` and `tooling/`. Wren's site (`wren-player`) follows the same rules. The splash site is the exception: its `ignore` command names `--release-only`, so it skips every push to `main` and builds production only when `.github/workflows/release.yml` posts to its build hook for a `vX.Y.Z` tag, which the ignore command cannot cancel. The hook is created in the site's Build & deploy settings (or `netlify api createSiteBuildHook`) and its URL kept as the `NETLIFY_SPLASH_BUILD_HOOK` secret; anyone holding the URL can spend a deploy's credits. To redeploy a site by hand, use Trigger deploy in the Netlify UI with Clear cache.

#### The control plane and the media plane

Netlify carries the control plane: the JSON, the pictures, the cookies and the live events, all through `/api`. The video, the original file and the subtitles are the media plane, and the Netlify page plays them from raven's public origin only, the one [Remote access](#remote-access) opens and core's `DEFAULT_SERVER_ORIGIN` names, as Plex does. Nothing is probed or measured and nothing falls back: if that origin cannot be reached, nothing plays, and media never travels through Netlify.

- **The origin is fixed at build time.** A Netlify build sets `VITE_API_ORIGIN` to `DEFAULT_SERVER_ORIGIN` (`@tooling/web/viteRaven`, which `vite.config.ts` uses), and the page's `main.tsx` hands it (`API_ORIGIN`, `apps/raven/web/src/lib/apiOrigin.ts`) to `@raven/ui`'s `followActiveServer`, which names it as the home server's media origin before the app renders, with no request to the server. A page whose `/api` is raven itself (served by raven, or Vite in development) names none and plays through its own `/api`, which is raven. Inside Raven, mpv finds its own way to the server.
- **Vhagar allows the page.** `RAVEN_WEB_ORIGINS` (in the [Configuration](#configuration) table) names the web app origins allowed to call raven from another origin (the media routes, and the JSON API with a Bearer, see [Several servers](#several-servers)), your Netlify site and, with one `*` in its first hostname label, its deploy previews; `RAVEN_MEDIA_SECRET` signs the tickets of a server without accounts. With accounts `ready` the tickets are [account tickets](#what-ready-enforces) and the secret is not needed. `RAVEN_MEDIA_ORIGINS`, and the public origin Remote Access adds after it, are what `GET /api/media-origins` lists for Raven and the device app, which still pick between them; the Netlify page does not ask.
- **The ticket.** The page asks raven through Netlify for a ticket, which stands in for the PIN cookie on the media origin, whose cookies Netlify's page cannot send. The player waits for it rather than start through `/api`. A ticket is good for 6 hours and for one video, sets no cookie and opens nothing else. With accounts `ready` it is an account ticket instead: five minutes at most, renewed by the page every two minutes and whenever the session's token is refreshed, and checked against the account on every request. The link that "Copy file link" copies carries it too, so it plays in VLC or IINA for those 6 hours, or with accounts `ready` for up to the account ticket's five minutes, less when the token it was minted with runs out first; once a player has opened the file with it, it keeps playing that file past them, for 12 hours at most, while the account keeps its access and a live token.
- **When the origin cannot be reached,** the player (`useMediaPlane` in `@raven/ui`) says so in a toast naming its host ("Couldn't reach raven at ..."), steps down its ladder as for any failure, and ends unplayable. Check that Remote Access is enabled and that the router still forwards the public port. raven still logs a warning once per start the first time a web origin's media comes through its proxy (a media request with no `Origin` whose `Referer` is one of `RAVEN_WEB_ORIGINS`), which a page built before this change would cause.

What Vhagar needs for each kind of origin Raven and the device app pick between:

- `lan`: a DSM reverse proxy rule, or Caddy, for `raven.home.<domain>` to `raven:8484`; a certificate for that name by DNS challenge; and a local DNS record, on the router or in DSM's DNS Server, pointing the name at Vhagar's LAN IP.
- `public`: the hostname and port of [Remote access](#remote-access), which raven lists by itself once it is enabled. This is the one the Netlify page plays from.

#### What still goes through Netlify

Netlify gives a proxied request 26 seconds to start answering, and counts its bandwidth. Posters, backdrops, logos, stills and people's photos go through Netlify's [Image CDN](https://docs.netlify.com/build/image-cdn/overview/) instead (`/.netlify/images?url=/api/pictures/...&w=<width>`), which resizes each to the width the page asks for, re-encodes it as WebP or AVIF, and keeps it at the edge for the next viewer. The CDN fetches a picture through the `/api` proxy with no cookie or token, so these pictures live at capability addresses, `/api/pictures/items/:id/:kind/:version` and `/api/pictures/people/:id/:version`, open to anyone: the version is a hash of the picture's source keyed with a secret only the server holds (`pictures` in its settings), so only someone a listing or a page showed it to can name it, and any other version finds nothing. They are `public, immutable`. A cached copy outlives an account's removal; a new picture gets a new address. Thumbnails, Edit images' previews, Fix match's posters and reviewers' avatars stay on their own routes, `private`, so Netlify's cache never keeps one that an account or the PIN opened for a single browser. A build only goes through the Image CDN on Netlify (`NETLIFY=true`); raven's own server and raven player fetch the same addresses straight from raven. raven compresses its JSON and subtitles with Brotli, or gzip for a browser that offers nothing better, so the Movies listing of about 3 MB leaves raven as about 360 KB; video, JPEG and PNG pictures, and live updates go as they are. Whether Netlify's proxy passes the compressed answer on to the browser is still to be checked: `curl -s -o /dev/null -D - -H 'Accept-Encoding: br' -H 'Authorization: Bearer <token>' https://<site>/api/libraries` should show `content-encoding: br`. It has to be a GET, since raven answers a HEAD of an API route uncompressed, and with accounts `ready` it needs a signed-in account's token, since the route answers `401` to anyone else; the open routes answer too little to be compressed.

### Several servers

Every raven server makes itself an id once, a random uuid kept in its settings, and answers it as `serverId` on `GET /api/health` and `GET /api/auth/config`. An account's list of servers (`public.account_servers`) and its pins (`public.library_pins`) live in Supabase and key on that id, since one server answers at several origins (the LAN, the public address, the Netlify proxy). `@raven/core`'s `createAccountDataClient` reads and writes both through PostgREST with the publishable key and the account's token.

So a page served by one server, by Netlify or by Vite can call another, the JSON API answers CORS for the origins in `RAVEN_WEB_ORIGINS`: a preflight allows `GET`, `HEAD`, `POST`, `PUT` and `DELETE` with `Authorization` and `Content-Type` (and the private network when asked), and every answer, a refusal included, names the origin with `Vary: Origin`. Credentials are never allowed, so no cookie crosses: the Bearer is the only way in, and a PIN unlock stays with the origin that set it. The event stream takes the Bearer too, so a page reads it with a fetch rather than `EventSource`, which sends no header. The media routes keep their own CORS (above). A foreign origin, and a request with no `Origin`, get no CORS headers.

In the web app the **home** server is the one that served the page (its own `/api`, which on Netlify is the proxy to `API_ORIGIN`), always first on the list with its id read from its account config; the account's others follow, from `account_servers`. **Settings → Servers** lists them, the one in use marked, adds one by its address (read by core's `serverOriginOf`, then asked for its `serverId` on its open `/api/health`, refused when it is listed already, the list is full, it does not answer or let the page in, or it is too old to have an id), and renames or removes the account's own. The side menu's foot, and the phone's More sheet, switch between them once there are two. The choice is kept per browser (`@raven/ui`'s `useActiveServer`, `raven-active-server` in localStorage) and goes home on a sign out or when the server leaves the account's list. A switch empties the query cache of the last server's answers (`followActiveServer`, keeping the account's own rows and the home account config) and the device's saved listings are kept per server. Another server is called at its own origin with the Bearer and no cookie (`serverClientsFor` in `@raven/ui`: one client whose base follows the active server), its event stream is read through `fetch` with the Bearer (`fetchEventSource`), and its media plays from its origin by account ticket, as Netlify's page does with the home server. Pins are written for the server in use and the library (**Pin** on the Libraries page); the side menu and the More sheet list the account's pins on every server, each with its server's name in very small type while there are two or more, and a pin on another server switches to it as it opens. Home's rows follow the pins on the server in use, or show every library while the account pinned none there. Pins and the server list need accounts `ready` and a signed-in account. Raven on the desktop does not switch yet: its page reaches one server through its own host. The device app switches too: see [Which server](#which-server).

What does not cross origins, as known limits:

- **An https page cannot call an http server** (mixed content). The list shows such a server as needing an https address and offers no switch to it, and adding one is refused.
- **The PIN unlock is a cookie of the server's own origin**, which a page on another origin neither sends nor keeps. On another server a locked library stays locked: the owner is told to unlock it on that server's own page instead of offered the PIN pad.
- **Guarded pictures do not load from another server.** Capability pictures (posters, backdrops, title art, stills, covers, artists' and people's photos, all `@OpenToAnyone()`) do, straight from that server, without Netlify's Image CDN, which fetches only its own site's `/api`. A video's thumbnail (`/api/media/:id/thumbnail`), Edit images' local previews, Fix match's TMDB posters and reviewers' avatars need the session's cookie or a Bearer, and an `<img>` sends neither across origins, so on another server they show as missing pictures.
- **A pin whose library is gone, or whose server does not answer, is left out** of the side menu until its server lists it again; it is not deleted.
- **A server must list the page's origin in its `RAVEN_WEB_ORIGINS`**, or the browser refuses its answers and it reads as not answering.

### Coming from weirwood

raven was called weirwood. Its database is now `raven.db`, and the server renames a `weirwood.db` it finds in the data folder, with its `-wal` and `-shm` files, the first time it starts. To move a running weirwood container over:

1. `docker compose down` in `apps/weirwood/`.
2. Move `apps/weirwood/data` to `apps/raven/data`, and copy your media volume lines from `apps/weirwood/docker-compose.yml` into `apps/raven/docker-compose.yml`.
3. `docker compose up -d --build` in `apps/raven/`.

The player forgets its volume and mute setting once, since the browser now keeps it under raven's name.

## How playback works

Which app plays which video codec, bit depth and HDR format as it is, Dolby Vision included, is a table of its own: [Which app plays which video](docs/video-support.md).

Three ways, cheapest first:

| Mode      | When                                                                                     | What the server does                                                       |
| --------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Direct    | The browser plays the file as it is, and the default audio track is wanted               | Serves the original file over HTTP range requests                          |
| Remux     | The container or audio is the problem, or another audio track is picked                  | ffmpeg copies the video untouched and converts the chosen audio to AAC     |
| Transcode | The browser cannot decode the video either                                                | ffmpeg re-encodes the video to H.264 (at most 1080p, HDR tone mapped) too   |

Direct play starts as soon as the first bytes arrive (about half a second for a 1080p file on the NAS over SMB), and seeking is just another range request. A remux costs little more than reading the file. A transcode is CPU heavy: fine for 1080p on a modern x86 core, not for 4K.

Before loading a file, the player asks the browser whether it can decode that exact container, video codec, and audio codec (`canPlayType`), using codec strings built from the ffprobe data in the index, and whether it could play a converted stream (`MediaSource.isTypeSupported`). Cards and pages carry the same check, and say only when nothing will work: "Won't play in this browser". A file the server converts, as most 4K files are, plays without a word. If a mode fails once playing (the browser said "maybe" and could not decode after all), the player steps down to the next one from the same spot; only when every mode has failed does it say why and offer the file link for VLC or IINA. The Playback menu has a "Quality" list, as Plex's does: "Play original quality" with the file's bitrate and picture, then "Convert to ..." for each size below the file and within the server's max height setting (`STREAM_QUALITIES` in `@raven/core`, 1080p at 20 Mb/s down to 328p at 0.7 Mb/s). A size is a transcode, asked for with `GET /api/media/:id/stream?mode=transcode&quality=<key>`: the frame is scaled to the smaller of the size and the setting, and the video bitrate is held under the size's. A `quality` on a remux, or an unknown one, is a `400`. When sizes are offered, "Play as" lists only the file as it is and a remux. Picking anything restarts playback from the same spot, drops the "connection too slow" step down, and a failure still steps down from the pick.

Converted streams are fragmented MP4 fed to the browser through Media Source Extensions (`ManagedMediaSource` on iOS). ffmpeg keeps the file's own timestamps (`-copyts -start_at_zero`, `frag_discont`, no edit list), shifted by one second so nothing goes negative, so a stream started anywhere lands at the right place on one timeline. Seeking inside what is buffered is instant; seeking outside it starts a new stream there, and the server kills the old ffmpeg as soon as its request closes. Fragments are capped at roughly one second even when a remux copies a file with widely spaced keyframes, so playback does not have to wait for a whole source GOP to arrive. The player reads at most a minute ahead, which holds ffmpeg back through the pipe, and prunes old frames in batches even when delivery stays below that limit. It normally retains about thirty seconds behind the playhead, shrinking that to five seconds when the browser reports a full media buffer. Retaining thirty seconds under memory pressure can otherwise stall playback permanently before there is anything the player is willing to remove. Seeking or closing the player cancels any buffer-space wait.

While nothing holds the reading back, the player also times how much video arrives against the clock. When a remux arrives slower than it plays, measured over fifteen seconds with less than ten seconds buffered ahead, the connection cannot carry it, and the player steps down to a transcode from the same spot instead of stalling every few seconds. A 4K HDR remux of a Blu-ray runs 70 to 80 Mb/s, more than Wi-Fi a room or two from the router often carries, while the 1080p transcode needs about 4 Mb/s. The step holds for the rest of that playback, audio track changes included, and the Playback menu and Playback info say what the connection carried against what the remux needed.

What that means in practice. Chrome and Firefox 156 were measured on a Mac with `canPlayType`; Safari is Apple's documented support. The player asks the browser itself, so treat this as a guide rather than a rule:

|                        | Chrome                  | Firefox      | Safari                  |
| ---------------------- | ----------------------- | ------------ | ----------------------- |
| MP4 / MOV              | yes                     | yes          | yes                     |
| MKV                    | yes                     | yes          | no                      |
| H.264                  | yes, 10-bit too         | 8-bit only   | yes                     |
| HEVC, including 10-bit | with a hardware decoder | yes on macOS | yes                     |
| VP9, AV1               | yes                     | yes          | depends on the hardware |
| AAC, MP3, Opus, FLAC   | yes                     | yes          | yes                     |
| AC3 / EAC3 (Dolby)     | no                      | no           | yes                     |
| DTS, TrueHD            | no                      | no           | no                      |

Audio is the usual blocker: most remuxes and many WEB-DLs carry EAC3, DTS or TrueHD.

Playback resumes where you stopped; reaching the library's **Watched at** (95% by default) counts as finished and clears the spot, so the next play starts from the top.

### HLS for native players

Players without Media Source Extensions, AVPlayer on Apple TV and iPhone and ExoPlayer on Android TV, get the same remux or transcode as HLS. The routes are on the media plane, so a media ticket (`?t=`) opens them, as it opens `file` and `stream`: an account ticket under accounts `ready`, the HMAC ticket only when accounts are `off`. With accounts `off` every URI a playlist names carries the request's ticket. With accounts `ready`, a master opened with an account ticket gives its session a capability of its own (`hls.` and 256 random bits, kept in memory only), and every URI the session's playlists name carries that in `?t=` instead, so a film plays past the ticket's five minutes. Only the capability opens the session's routes, for that session and media, and only for 12 hours from the master, however often it is used. A wrong, expired or foreign capability gets `404`, and so do an account ticket, a Bearer and the cookie on a session that has one; a request with no credential, a legacy ticket or `?t=` given twice gets `401 signed_out`. The session is rechecked as an open stream is (see [What `ready` enforces](#what-ready-enforces)), and ends, with its capability, when the account is removed or fails an integrity check, when the owner's PIN unlock it was opened with goes (a relock or its lapse) and its library is locked, when it is forgotten, when its 12 hours are up, or when the server restarts; its next request gets `404`, and the player opens the master again with a new ticket:

| Route | What it answers |
| --- | --- |
| `GET /api/media/:id/hls/master.m3u8?mode=remux\|transcode&audio=&quality=` | Opens a session holding `mode`, `audio` and `quality` (read as for `stream`), and lists one variant with its `CODECS`, `RESOLUTION` and `BANDWIDTH`, plus a WebVTT rendition for each text subtitle track |
| `GET /api/media/:id/hls/:session/video.m3u8` | The whole film as a VOD playlist of segments, behind its init |
| `GET /api/media/:id/hls/:session/init` | The `ftyp moov` every segment plays after, `video/mp4` |
| `GET /api/media/:id/hls/:session/segment/:n` | Segment `n`, `video/iso.segment` |
| `GET /api/media/:id/hls/:session/subtitles/:trackId` | A text track's playlist, six-second segments on the video's timeline |
| `GET /api/media/:id/hls/:session/subtitles/:trackId/:n` | The cues showing in segment `n`, as WebVTT with an `X-TIMESTAMP-MAP` |

- **Nothing runs until a segment is asked for.** A session is one ffmpeg at a time cutting six-second segments into `<data>/hls/<session>/`: a request for a segment it is about to write waits, one far from it restarts it there, and it pauses ten segments ahead of the furthest asked for. A session unasked for a minute stops its ffmpeg and deletes its files, and resumes on the next request; one unasked for six hours is forgotten (404, open the master again).
- **Remux segments start on the file's keyframes,** probed once per file (a whole read, up to `KEYFRAME_PROBE_TIMEOUT_SECONDS`) and kept in the index. The probe starts in the background when a player reads the file's tracks, so it is usually done by Play. A file whose keyframes lie more than twenty seconds apart, or whose video HLS cannot carry, answers `409` to a remux: transcode it. A transcode puts a keyframe on the frame nearest every six seconds from the picture's first frame.
- **Audio** is copied when it is AAC, AC-3, E-AC-3, ALAC or FLAC, and becomes E-AC-3 otherwise, keeping up to 5.1.
- **Timestamps** are the file's own clock plus one second, so a file whose clock does not start at zero, as a broadcast recording's does not, has its subtitle cues moved onto it.
- **Settings** apply as to `stream`: conversion off refuses both modes with `403`, remux only refuses a transcode. Playlists are compressed; the init and segments never are.

### Device downloads

A device whose player cannot open a video's original (AVPlayer on an iPad, with an MKV) downloads an MP4 copy the server makes instead. Both routes are a video's, held by the PIN lock as `file` is:

| Route | What it answers |
| --- | --- |
| `GET /api/media/:id/device-download` | Where the copy of the file as it is on disk stands: `ready` with its `bytes`, `preparing` with its `progress` from 0 to 1, or `failed` with a plain `message`. Asking starts the copy when none is cached or running; a failure is said once, and the ask after it tries again. A track is a `409` |
| `GET /api/media/:id/device-download/file` | The finished copy, `video/mp4`, with byte ranges, on the media plane: opened by a media ticket and kept open past its five minutes by the ticket's pass, as `file` is. `409` while it is not ready |

- **The copy is a remux.** The picture is copied (HEVC under the `hvc1` tag); an audio track is copied when it is AAC, AC-3, E-AC-3 or MP3, and becomes E-AC-3 otherwise, keeping up to 5.1; text subtitles become `mov_text` and picture ones are left out, and a file whose subtitles will not convert is copied again without them. Languages, titles and chapters are kept, and the index goes first.
- **A browser asks for `?variant=sdr`** on both routes, for a copy every browser plays offline: the picture encoded again as 8-bit H.264 in BT.709, HDR tone mapped, with AAC stereo sound. Dolby Vision profile 5 has no such copy, and asking for one fails. Without `variant` the copy is the remux above, as the apps ask for it, and the two are cached side by side (`<mtimeMs>.sdr.mp4`) under one cap.
- **Copies are cached** under `DATA_DIR/device-downloads/<mediaId>/<mtimeMs>.mp4`, at most two made at once, up to `DEVICE_DOWNLOAD_CACHE_GB`; past it the least recently served go first, swept at start, every 6 hours and before each new copy, never one being sent. A copy needs the original's size free on the disk to start.

## Audio tracks and subtitles

The settings button (or `c` for subtitles) lists every audio and subtitle track in the file, read with ffprobe when the player opens it. Picking an audio track other than the file's default plays through a remux. The player remembers the last audio language picked, whether subtitles were on, in which language, and how big.

Subtitles come from the file itself (SRT, ASS, WebVTT, MP4 text) or from files beside it named after the video: `Movie (2020).en.srt`, `Movie (2020).en.forced.srt`, `Movie (2020).English.sdh.ass`. They are drawn by the player rather than the browser, so they look the same everywhere and follow `+` and `-`. Embedded tracks are extracted five minutes at a time, so the first cues arrive after reading minutes of the file rather than all of it, and cached under `<data>/subtitles/`. Picture subtitles (PGS, VobSub) are listed but cannot be shown.

## Keyboard

YouTube's shortcuts, and `?` shows them in the player.

| Key                    | Action                                                 |
| ---------------------- | ------------------------------------------------------ |
| `k`, space             | Play or pause                                          |
| `j` / `l`              | Back / forward 10 seconds                              |
| left / right           | Back / forward 5 seconds                               |
| up / down              | Volume                                                 |
| `m`                    | Mute                                                   |
| `f`                    | Full screen (double click too)                         |
| `c`                    | Subtitles on or off                                    |
| `+` / `-`              | Bigger / smaller subtitles                             |
| `0` to `9`             | Jump to 0% to 90%                                      |
| Home / End             | Start / end                                            |
| `,` / `.`              | Pause, then one frame back / forward                   |
| `<` / `>`              | Slower / faster                                        |
| `Esc`                  | Close a menu, leave full screen, or back to the library |

## Home and search

Home opens on a hero that takes turns with up to `HERO_COUNT` titles (10 by default). Until the admin curates it, it shows each library's most recently released movie, show or album, a library at a time, leaving out a library whose **Include in hero display** is off. Once the admin curates it, it shows exactly that lineup, in its order, and nothing else. The admin curates on **Curate** (`/curate`, in the Manage group): a search for movies, TV shows and albums to showcase, the lineup to reorder or take titles out of, **Back to newest releases**, and a preview of the hero itself. A movie's or show's page also has **Add to hero** (and **In hero** takes it out). Only a title with a poster and a backdrop, or an album with a cover, in a library included in the hero and not locked, can go in, and only while the hero has room. Anyone else who opens Curate, or any other page only the admin may see, is told they are not authorized to see it. Below it Home lists what is being watched, then a row of each library's newest releases, including audio: only the libraries the account pinned on this server while it pinned any here (see [Several servers](#several-servers)). The search beside its title looks through every library by title (the same match a library's own search makes), and shows what it finds in place of those rows: a row for each library holding a match, its first 16 by title, whose heading opens that library on the same search to list them all. A locked library always stays out, even once the PIN has opened it. The search rides in the address (`/?q=heat`), so Back from a result lands on it again, and Home in the side menu clears it.

Every search box, on Home, a library's page and in Fix match, searches once typing pauses for a fifth of a second rather than on each keystroke; Enter, or Fix match's **Search**, searches at once.

## Music albums

Music libraries use the album folder as their identity, not individual tracks' album titles or MusicBrainz IDs. Explicit disc subfolders such as `CD1`, `CD 02` and `Disc 3` belong to the parent album. Keep separate editions in separate folders. Tracks retain their individual artist credits and disc ordering.

On upgrade, Raven reconciles existing album records in a transaction. Track/media IDs, playlists and listening history stay intact. Album favourites transfer per account; splitting an album previously shared by separate folders copies its favourite to both. Conflicting manual matches are not silently merged: the server logs the affected album IDs, and their scan reports the conflict. Use **Fix match** to resolve those choices, then restart Raven to repeat the reconciliation. Back up the server's data directory with Raven stopped before upgrading; the repair never edits music files.

Run **Full scan** after upgrading to re-read tags and discover local artwork. Full scans re-read music even when file sizes and timestamps have not changed; quick scans remain incremental. Artwork uses named files such as `cover.jpg`, `folder.jpg` and `front.jpg` in the album or disc folder, embedded pictures, then the Cover Art Archive. A failed selected image falls through to another candidate. A full scan discovers new or replaced artwork without a server restart.

Release dates retain their actual precision: a full date when tags or MusicBrainz provide one, otherwise a month, year or no date. An edition's release date is distinct from its original-release year. Already-matched albums with incomplete dates are enriched in the background, at MusicBrainz's rate limit; unavailable metadata is not invented.

The album grid shows a count and sorts by title, album artist, year, release date, date added, date played, plays or a stable random order. Unknown dates stay last in either direction. Listening-based sorts use only the signed-in account's history. The address retains sort choices, and **Play** queues all matching tracks in the displayed album order, including libraries larger than one track page. Critic and personal rating sorts are not provided.

## Library settings and views

Each library keeps its own settings on the server, so every browser opens it the same way.

- **Type**: Movies, TV shows, Anime movies, Anime shows, Family movies, Family TV shows, Documentaries, Sporting events, YouTube videos or Other. New libraries, and those made before types, are Other. It shows beside the video count, gives the library its icon until it picks another (see **Icon**), and can be changed in **Edit** at any time. A Movies, Anime movies, Family movies, Documentaries or Sporting events library reads its files' names and matches them to TMDB movies, falling back to TV documentaries when the movie search has no title match, as some feature-length releases are catalogued only as TV, and as TMDB lists events like UFC cards, and a TV shows, Anime shows or Family TV shows library to TMDB shows (see [Metadata](#metadata)). YouTube videos are not on TMDB, so they keep plain file names like Other. Changing the type matches the files again, or goes back to plain file names; Fix match choices stay. Between two types matched to movies, or two matched to shows, each file is picked again where it stands, so the cards stay up meanwhile and a file that keeps its movie or show keeps its split and edited metadata. Only a change between two types that are never matched (YouTube videos and Other) leaves the files as they are.
- **Icon**: the one the library wears in the side menu, beside its name on its page and on the Libraries page, picked in **Edit** from 24 that span films and shows, sport (UFC, basketball, soccer, American football) and audio (music, lossless music, podcasts, audiobooks). Until one is picked, the library wears its type's, and changes with it; one picked, the type's own included, stays through a change of type.
- **Save where each video stopped**, on by default: leave a video and come back to pick up where it stopped. Turned off, nothing new is saved and nothing resumes, but saved spots are kept for when it is turned back on.
- **Pins are the account's, not the library's.** A pinned library gets its own link under Home and Favourites, above Libraries and Settings, which keep to the foot of the menu (the end of the row on a narrow screen). Each account keeps its own pins in Supabase (`public.library_pins`, see `supabase/README.md`), keyed by the server's id and the library's, so a pin follows the account to every app and may name a library on any of its servers; the server holds no pin. Libraries whose videos are mostly 4K come first, on the Libraries page and on Home, then the rest by name.
- **Watched at**, 95% by default: how far into a video playback must get for it to count as watched, as a whole percentage from 1 to 100. It is also where the resume spot clears, so a play that counts as watched never leaves a spot; set low, a library gives up its spot early (at 50%, halfway). Libraries still at the old default of 90 moved to 95, and a spot already at or past its library's percentage was cleared with it; a video last stopped between 90% and 95% is in progress again.
- **Include in hero display**, on by default, a checkbox on the library's card on the Libraries page while the [admin lock](#admin-lock) is off (`PUT /api/libraries/:id/hero`): off, none of the library's titles show in Home's hero, whether by release date or because the admin picked them, and none can be picked. A locked library is never in the hero, for anyone, even for the admin with the PIN entered: its box is off and cannot be ticked, locking a library turns it off, and the server refuses to turn it on (`400`). What is in progress in a locked library shows on Home only for the admin.
- **Refresh automatically**, on by default: raven takes in videos as they are added, removed or renamed, without a rescan, two ways at once. It watches the library's folders: changes gather until the folders have been still for two seconds (a copy in progress keeps them busy), then only the places that changed are looked at again, and every open page updates on its own. A watch hears only of what changes on raven's own machine, so a library with a folder on a share mounted from another one (SMB, NFS or FUSE) is instead checked every `QUICK_SCAN_INTERVAL_MINUTES` (10 by default; 0 turns it off) with a quiet **quick scan**: every folder is read again, but only the files the index does not know are stat'ed and probed, so a settled library costs a directory listing and nothing more. A check shows on the library, and moves its quick scan time on, only once it finds a video added, moved or removed, and it leaves a file whose probe timed out to the next scan someone starts. A library whose folders are all on raven's own disks gets no checks; its watch is enough. Either way a renamed or moved file stays the same video: its progress, favourite, history, match and thumbnail go with it, and its changed date moves on. The watch sees a video replaced under its own name; the quick scan cannot (its folder looks the same), so a library whose share does not report its changes needs a full scan for that. On Linux each folder takes one inotify watch; a library that cannot be watched (a share that went away, or a system out of watches, see `fs.inotify.max_user_watches`) is left to its quick scan, and watched again the next time a library is saved. A network share mounted from another machine never reports changes made elsewhere, so there the quick scan is what keeps the library current. A **full scan**, which reads every file, runs only on **Full scan**, when a library is added, or when its folders change, and never on a timer; with `SCAN_ON_START` every library gets a quick scan on boot. Each library says when its last full scan and its last quick scan finished, and remembers both across restarts.
- **Lock with the PIN**, off by default: a private library. Its videos, their files, thumbnails and paths, its history, and its movies and shows stay behind `LIBRARY_PIN` until the PIN is entered; the server answers `423 Locked` until then, so no page or player can reach them. Entering it opens every locked library in that browser for 12 hours, until **Lock** on the library's page, or until the server restarts. Any type of library can be locked, and the lock stays through a change of type. Locked libraries keep their name and their icon in the side menu, with a small lock on the icon, drop out of cast pages and Favourites while locked, and stay out of the search from Home even once the PIN has opened them. Their videos, shows and seasons can be favourites once the PIN is entered, and Favourites lists them only while it stays entered. On the Libraries page a locked library shows only its name, type and counts: its folders, the picture of its newest video and what its last scan said about its folders stay on the server, and **Edit** asks for the PIN. Once the PIN is entered it shows like any other library, marked Unlocked. Five wrong PINs in a row make it wait a minute. Without `LIBRARY_PIN` no library can be locked, and one already locked stays shut. All of this is with the [admin lock](#admin-lock) off; while it is on, locked libraries are not there at all, and none can be locked.
- **Sort**: title, recently or oldest added, recently changed (found, renamed, moved or replaced), largest or smallest file, highest or lowest bitrate, highest or lowest resolution (by pixel count), newest or oldest release, or random. A library opens on newest releases first, and after that on the sort it was last left in on this browser; a sort named in the address overrides both. Videos not yet probed, and files with no year, go last. Titles sort without a leading "The", "A" or "An". Random holds its order while the page is open, and each visit starts a fresh deal.
- **View**: a grid of cards, a list, tiles (rows with a small thumbnail), or grouped: by matched or not (Matched above Not matched, so what needs a Fix match is in one place), resolution, video codec or month added. Each bucket is a folded row with its count; click it to open the cards. The page of a library matched to shows splits the same way, its shows under a Matched row and the leftover files under Not matched, both folded to start.

Libraries never mix on a movie's or an episode's page. One kept in two libraries, a 4K library and another say, has a page in each showing only that library's files, with its count of files, its versions and Play keeping to them. A link from a library, its cards, Home, Favourites or History opens the page as that library shows it (`/movies/79?library=4`); a link that names no library, as a person's credits, keeps to the library of the file Play would start (the one in progress, else the best). Edit images still lists every file the pictures go with, since a movie's pictures are its own in every library.

Library pages open in a grid with newest releases first, and after that on the sort and view each was last left in on this browser (`web/src/stores/libraryViews.ts`, written into the address); a sort or view already in the address wins, so links and refreshes land where they point. The saved grouping still applies. The other settings are in **Edit**. Changing a setting or the name never rescans; only a change of folders does. Sort, view and grouping can be changed with the [admin lock](#admin-lock) on; a grouping change holds for every browser, while the sort and view a library reopens on are this browser's. **Edit** needs the lock off.

In every library and view, a strip runs down the right edge of the screen and stays there as the page scrolls, stepping through whatever the listing is sorted by, in its order: the alphabet for titles (a title files under its letter without a leading "The", "A" or "An", and # holds the ones that start with no letter), round steps of bitrate under Mb/s or of size under GB, resolutions, years (decades over a wide span), whole scores in the library's source, and months (years over a wide span) for when videos came or changed. Values not known yet sit under ? at the end. A step jumps to the first card under it in the order shown, opening a folded bucket on the way; a step no card falls under is there but cannot be pressed. A TV library steps its bitrate every 5 Mb/s, each show by its files' mean bitrate, and spells out titles for size and resolution, which its shows sort by title for. A random order has no strip, and neither has a TV library sorted by when videos changed.

Beside the sort, **Play** starts the first video as the page shows it (the top of the first group in the grouped view) and **Shuffle** starts a random one, whatever the sort. Both keep to the search.

## Library tabs

A library's page opens on **All**, its listing with the search, sort and view above. Its tabs run down a rail at the left, each with its icon and count, over what can be done to the library (History, the scans, Edit); Play and Shuffle sit beside the library's name. Under 1024px the tabs are pills that wrap onto rows and the library's tools wait behind **Manage**; on a phone the tabs are one picker, the sort and the view are menus, and Manage opens a sheet, so nothing scrolls sideways. The tabs each have an address of their own under the library's (`/libraries/4/sagas`), so they can be linked to and the back button steps between them, and each reads only what it shows:

- **In progress**: the videos left partway through, the most recently watched first. Empty in a library that does not save where videos stop.
- **Favourites**: the library's own favourites, most recently marked first.
- **Sagas**, in a library matched to movies: the movies gathered by the TMDB collection they belong to (The Lord of the Rings Collection, say), by name, each a deck of its posters, the first movie on top, with how many there are and the years they span. Pointed at or focused, a deck fans out like a hand of cards; it opens the saga's own page (`/libraries/4/sagas/119`), with its movies oldest first to pick one to watch. Behind its title the saga's page shows each movie's backdrop in turn, first to last and round again, and pointing at a movie leaves that backdrop up rather than bringing the movie's in. **Edit backdrop**, with the admin lock off, picks how each comes in (a crossfade, a slow Ken Burns zoom, or a slide), or turns the slideshow off and holds one movie's backdrop still; each library keeps its own pick for each saga. A browser that asks for less motion holds the slideshow still. **Play all** plays the movies one after another: as each ends the next starts, the player stays full screen, and **Next** skips ahead. A collection shows once two of its movies are in the library. Movies matched before sagas were kept learn theirs in the sweep on start, one light call each, with no scores fetched again.
- **Not matched**, in a matched library: the files no movie or show was found for, or still waiting, each with **Fix match** in its menu.
- **Duplicates**, in a library matched to movies: every movie with more than one file, each file with the cut its name reads as (what the name says past the title, year and release, `Alexander 2004 Revisited the Final Cut (2004)` being `Revisited the Final Cut`), else Standard. **Split apart** gives every file a card of its own, titled with its cut or its release (`300 (WEBDL-2160p)`); **Smart split apart** gives each cut its own card and keeps copies of one cut together, so `Alexander (Revisited the Final Cut)` stands beside `Alexander`, which keeps the Remux and the WEBDL. A split movie stays in the list as its separate cards, any that still holds several files splittable again, with **Put back together** to combine them. A split is kept on the files, so rescans and renames keep it; a file found later joins the movie's own card. A split card opens the movie's page on its own file (`/movies/7?file=11`), so Play starts that cut.
- **Dolby Vision**: the library's Dolby Vision files, profile 5 and profile 7, there only while the library holds some.
- **Recently finished**: the last 48 videos that count as watched, by the library's **Watched at** setting or because they were marked watched, each with the day it last played or was marked, and a link to the full [History](#history).

A tab the library's type has no use for, as after a change of type, opens All instead. A locked library shows no tabs until the PIN is entered.

## History

Each library's **History**, linked from its page and its row on the Libraries page, lists the videos played or marked in it, last played first and split into days. **Watched** shows the ones that count as watched; **All played** adds the ones that stopped short, with how far they got.

- A play is recorded when a video starts, and its furthest point as the player saves its position (every 10 seconds, on pause, and on leaving). Starting the same video again within half an hour of its last report is the same play.
- A video counts as watched once any play gets to the library's percentage, or when it is marked watched. One whose length is not known yet counts only by a mark.
- A play is one of three kinds: a real play (which counts), a mark that **Mark as watched** wrote (which always counts, and shows as "Marked watched" with no play counted), or a real play that **Mark as unwatched** set aside. A set-aside play stays in the history, counted among the plays, but never counts as watched and its furthest point is not shown; marking unwatched is a clean slate, and only plays after it count. Playing a video again after that starts a new play.
- History is kept whatever **Save where each video stopped** says; that setting is only about resuming. A video's plays go when the video leaves the library.

## Marking watched

A watched video's card carries a check in the corner of its picture (and beside its title in a list), and a card in progress keeps its resume bar; one watched and then started again shows both. A show, season or saga card shows a check when everything in it is watched and the number left unwatched when some of it is, and nothing when none is; a screen reader hears "Watched" or "6 unwatched episodes". History tiles leave the check off, since their note already says.

**Mark as watched** and **Mark as unwatched** in a card's menu mark that video's card: the files of a movie that share it, or the file by itself. A movie's or episode's page has a **Watched** button beside the favourite heart. The show, season and saga pages have one too, which reads as partly pressed when some of what they hold is watched: pressing it marks everything watched, and pressing it again marks everything unwatched. Each episode on a season page has its own **Watched** button. A video marked shows at once; a show, season or saga shows once the server has answered, since its counts and next episode come from there.

**Select mode** marks many at once. **Select** starts it: in a library's toolbar on **All**, in a small header on **In progress**, **Favourites**, **Recently finished** and **Sagas**, and beside Play on a saga, show or season page. On a screen with a pointer, each card also shows a checkbox when pointed at, and ticking it starts select mode with that card selected. While selecting, a click on a card selects or deselects it instead of opening it, a shift-click selects every card between the last one clicked and this one in the order they show (a sorted list included; cards folded away in a closed bucket are skipped), and each card has one tab stop, its checkbox. A bar at the foot of the page counts the selection and offers **Select all** (closed buckets included), **Mark watched**, **Mark unwatched**, **Clear** and **Done**. Marking sends the whole selection in one request, and the bar then says "Marked 12 watched"; the selection stays, so the other button reverses it, and a failure keeps it too. **Done** and Escape end select mode, as does leaving the page or changing tab; focus goes back to **Select**. A file marks its card, a show or season card marks everything under it, an episode row marks the episode, and a saga marks its movies, so the kinds mix freely. Home, the History page, people pages and search results have no select mode.

## Favourites and deleting

Every card has a menu, from the button in its corner or a right click; on a screen with a pointer, the button shows when the card is pointed at or focused. **Favourite** marks the video and lists it under **Favourites** in the side menu, most recently marked first, across every library but those still locked. A show's or season's page has a heart beside Play that does the same for the show or season, which **Favourites** lists before the videos, with pills to narrow the page to Shows, Seasons, Movies, Episodes or Other videos. A locked library's videos, shows and seasons have the heart and the Favourite in their menu too, once the PIN is entered; while it is locked they show nowhere, Favourites included. The player has the same heart at the top, beside the video's title, so a video can be marked while it plays: pressing it marks or unmarks the video without stopping it, and the heart fills once it is a favourite. **Mark as watched** (or **Mark as unwatched**, once it is) comes next and, like Favourite, is there with the admin lock on; see [Marking watched](#marking-watched). The rest of the menu needs the [admin lock](#admin-lock) off. In a matched library it has **Fix match** and **Refresh details** (see [Metadata](#metadata)), and on a matched movie or episode **Edit images**, which opens the movie's (or the episode's show's) pictures in a dialog over the page, the same as **Edit images** on its page. It ends with where the file lives, and choosing it copies the path. **Delete** asks first, then removes the file from disk and the video from the index, along with its thumbnail, progress and favourite. There is no undo.

## Admin lock

This is how a server without accounts (`off`, see [Accounts](#accounts)) keeps management to its admin. With accounts `ready` there is no admin lock: the [owner](#what-ready-enforces) manages, every other account only browses and plays, `ADMIN_PASSWORD` authorizes nothing and the PIN opens locked libraries for the owner alone.

The admin lock keeps what only an admin should do out of every other browser's reach. It is on in every browser until the admin password is entered there, and while it is on:

- Locked libraries are not there at all: not in the side menu, on the Libraries page, on Home, in Favourites or on a cast page, and an address of one answers as if there were no such library, so nothing asks for the PIN. No library can be locked either, as it would drop out of sight.
- raven can be watched, not managed. No library can be added, edited, deleted, scanned, have its ratings updated or matched again, and the server's folders cannot be browsed. No Fix match, AI suggestion, **Refresh details**, **Edit metadata** or **Edit images** can be saved, and no duplicate split apart or put back together. **Playback** and **Display** in **Settings** can be read but not changed. The buttons and menu items for all of this are left out, and the server answers `403` to them.
- A library's sort, view and grouping still change: its page saves them through a route of their own, `PUT /api/libraries/:id/view`, which takes nothing else.
- No video can be deleted, and no file's path is shown: the card menu leaves out **Delete** and where the file lives, and the server answers `403` to both.
- No folder is shown: a library's folders are left off the Libraries page and out of the API, and so is what a failed scan says about them. **Streams** is left out of the menu, and the server answers `403` to its routes.

The toggle is at the foot of **Settings**. Turning it off asks for `ADMIN_PASSWORD` and holds in that browser only, until it is turned on again there: a refresh, a closed browser, a server restart or a redeploy leaves it off. The browser keeps its cookie for 400 days, renewed each time a page reads the lock. Changing `ADMIN_PASSWORD` turns the lock back on in every browser, the way to shut out one that should no longer have it. The cookie is signed with a secret raven makes once and keeps in its database (in `DATA_DIR`), so starting from an empty data folder turns it back on too. Turning it on waits 15 seconds before it holds, with the seconds counting down beside it; unticked again in that time, it goes off with no password, so a slip of the finger costs nothing. Five wrong passwords in a row make it wait a minute.

`ADMIN_PASSWORD` must be 10 characters or more, with lower and upper case letters, a digit and a symbol. Without it, or with a weaker one (the server logs a warning on start), the lock stays on everywhere.

## Streams

**Streams** in the side menu, with the [admin lock](#admin-lock) off (or as the owner, with accounts on), lists what the server is sending right now, one card per stream. A closed card shows the video and its library, who is watching (the account's email with accounts on, else the device and browser), tags for the picture, the audio track and what reaches the player, the rate the server is sending at and how it is sent (direct play, remuxing or transcoding), and how far along it is. Opening a card adds four panels: the viewer's account, device and address; the picture's resolution, range and codec and how it is sent; the audio track's language and format and what it becomes; and the rate now against the file's average. Every card starts closed. The list is read every two seconds.

- **One stream is one viewer's use of one video.** A stream is told apart by the address and the `User-Agent` header of its requests, and by the account with accounts on, so two accounts on one browser are two streams. Behind a proxy the address is the first one in `X-Forwarded-For`; the header is the client's to set, so it is a label and nothing more. Device and browser are read from `User-Agent` the same way.
- **The audio track** is the one a remux or transcode asked for, then the one the player names in each progress report. A player older than this names none, and direct play to it shows no track.
- **The rate** is what the server sent across the stream's responses over the last 10 seconds, so a player filling its buffer shows high and a paused one shows nothing moving. A converted stream's audio is always AAC stereo.
- **Live** means a request, a progress report or bytes going out within the last 30 seconds. A paused player drops off once it stops pulling bytes, and comes back when it plays. Progress is the spot the player last reported, every 10 seconds of playback.
- **Stop** closes the stream's connections and kills its ffmpeg. The player is free to ask again, and a stream that comes back is listed as a new one.
- Streams are held in memory: a restart empties the list.

## Metadata

A Movies, Anime movies, Family movies, Documentaries or Sporting events library knows what each of its files is: posters, titles and years on its cards, and a page for every movie with its backdrop, director, content rating, runtime, genres, its scores, summary, the file's video, audio and subtitles, its other versions, a cast and crew row with photos, and reviews. A TV shows, Anime shows or Family TV shows library lists its shows the same way, with a page for every show, season and episode. Every person in a cast row has a page with what TMDB says of them and everything it credits them on, the titles raven holds marked. YouTube videos and Other libraries stay as they were.

- **Turning it on.** Put TMDB's API Read Access Token, or its 32-character API key, in `apps/raven/.env` as `TMDB_API_TOKEN` (copy `.env.example`; on Vhagar the file sits beside the compose file, and `update.sh` makes an empty one if there is none). Without a token, or without the internet, raven works as before, with movie names tidied into titles and years.
- **Names.** Radarr's `Movie (Year)/Movie (Year) Quality.mkv`, scene names like `The.Matrix.1999.1080p.BluRay.x264-GROUP.mkv`, Plex's `{edition-...}`, an edition named bare at the end of the title (`Avatar Theatrical Cut`, `Spy (Extended)`, `Dances with Wolves (Directors Cut)`), id tags (`{tmdb-603}`, `{imdb-tt0133093}`, `[tmdbid-603]`) and an article sorted to the end (`Whale, The (2022)`) are all read. An edition is one more version of the movie: one card, each cut playable. A movie's own folder is read first when it has a year. Episodes read Sonarr's `Show (Year)/Season 01/Show - S01E02 - Title Quality.mkv`, scene names, `S01E01-E02` and `S01E01E02` for a file holding two episodes, `1x02`, three-digit episodes (`S01E012`) and a `Season N` or `Specials` folder when the name has no code; the show comes from the first folder, then the file name, then the letter or group folder its titles sit in, or the library folder, without Sonarr's country suffix (`Euphoria (US)`). Plex's extras folders (`Featurettes`, `Trailers`, ...) and suffixes (`-trailer`, ...) are never matched.
- **Letter and group folders.** Letter folders and group folders are read as holding the titles: in `A/Andor/Season 1/` the show is Andor, and in `Requests/Cupertino/Season 1/` it is Cupertino. A letter folder is one letter, `#`, `0-9` or a run such as `A-C`. A show named with one letter keeps its name when its season folders sit right under it (`K/Season 1/`). In a movie library, a folder with no year that holds folders with years (`Requests/25th Hour (2002)/`) is a group folder too. Edit library shows what each path was read as, and "Read letter and group folders" turns this off for a library whose folder names really are titles. The first start after upgrading reads lettered libraries again: TV files under letter folders go back to matching once, and a Fix match that covered a whole letter folder is dropped.
- **Matching.** A Fix match wins, then an id in a name or in a Radarr NFO (`movie.nfo` or `<file>.nfo`, ids only), then a search by title and year that takes only a sure answer: the same title (ignoring case, accents, punctuation and a leading article) in the same year or one either side, or the only result in the right year; a name without a year (Sonarr's show folders carry none) takes the result with its title. Two results with the same title, a remake or a show TMDB lists twice, go to the more popular one. Anything else is **Not matched**; raven never guesses at a different title. A library's type steers which result that is: an Anime library takes Japanese animation first, then any animation, then anything else with the title; a Family library takes family films and animation first; and a Documentaries library takes documentaries first. So `Cowboy Bebop/` is the 1998 anime in an Anime shows library, and the more popular 2021 series in a TV shows one. Matching needs only the name, so new files match while they are still being probed.
- **One card per movie.** A movie kept in two qualities is one card, its best version (most pixels, then biggest file), saying how many there are; the page lists them all, each playable.
- **Shows.** A show is matched once per show folder, and each season fetched once; every file links to its episode (both, for a two-episode file). An episode TMDB does not list (another order, or absolute numbering) still sits under its show and season with the name its file gave. A TV library's cards are its shows, with the years, how many episodes are on disk, and Play for the first episode not yet watched; the files no show was found for sit under **Not matched** below. The show page has its seasons and the cast over the whole run; a season page lists only the episodes on disk; an episode page has its still, air date, guest stars and file.
- **Season and episode pictures.** `Season01.jpg` or `season01-poster.jpg` in the show's or the season's folder (`season-specials-poster` for Specials) beats TMDB's season poster, and `<file>-thumb.jpg` beats an episode's still.
- **Pictures.** `poster`, `folder` or `cover`, and `fanart`, `backdrop` or `background` (`jpg`, `png`, `webp`) beside a movie win over TMDB's, as do `<file>-poster` and `<file>-fanart`; folder-wide ones count only when the folder holds that one movie. Posters come 185, 342 and 500 px wide (about 16, 43 and 80 KB) and are fetched at all three as soon as a movie matches; a card asks for the narrowest its screen shows sharp, and a movie's page for the widest. Backdrops and photos are fetched the first time they are shown. A movie's or show's page shows its title as TMDB's logo, a PNG in your language or without text, drawn in white when it is dark; it falls back to the words when there is none or it fails. Shows matched before raven kept their logos learn them in the sweep on start, one light call each. **Edit images** on a movie's or a show's page lists, on a Poster tab, a Backdrop tab and a Logo tab of TMDB's PNG logos, every picture the movie or show could show, the one beside the files and all of TMDB's in your language or without text, with the current one marked, and the files that are this movie (an Extended cut beside the theatrical one), since they share the pictures. A choice is kept through refreshes; picking the one beside the files goes back to raven's own order.
- **Settings, Playback.** `/settings` holds how the server plays video, for every viewer: whether the original file plays only when the browser can take it or always; whether the server remuxes and transcodes, remuxes only, or converts nothing; the size (4K, 1080p, 720p) and quality (low, medium, high) of a transcode; which hardware encodes (auto, VideoToolbox, VAAPI, CPU only), shown against what it comes to after the test encode; whether HDR is tone mapped; and **Find intros and credits**, whether seasons and films are analysed in the background for them (`MARKER_DETECTION=off` stops it whatever this says). A change takes effect on the next play, and the hardware choice on the next transcode. Changing them needs the [admin lock](#admin-lock) off.
- **Settings, Display.** How pages look, for every viewer: **Movie titles** shows each movie's and show's title as its logo where TMDB has one, or spells every title out in type. **Reset to defaults** puts it back with the playback settings.
- **Edit metadata.** Beside Edit images on a movie's or a show's page: the title, year, content rating, tagline and summary the page shows, each above what TMDB says. What is written shows instead of TMDB's words; TMDB's stay underneath, come back with Use TMDB's, and a refresh never touches an edit. The wand beside the title puts the file name's edition in brackets after it: `Heat (Director's Cut)`. They sit in `<data>/images/`, and the browser only ever talks to raven. On a movie's page, Edit metadata starts with the names of the files on the movie's card, counted once there are two or more. **Split apart** there gives every one of them a card of its own in the library, as it does under Duplicates, so a file that is another movie can be put right with Fix match on its own page; once split, the movie's other cards are listed as links, with **Put back together**. A movie's page shows one card's files: a split card's link names its file.
- **Ratings.** Cards show the library's chosen source (TMDB, IMDb, Rotten Tomatoes or Metacritic); the list and tile views show every score a movie or show has.
- **Fix match.** From a card's menu or the movie's page: search TMDB, pick the right one, or say it is not a movie. Movie searches also offer TV documentaries when the movie catalogue has no title match, such as Dahmer on Dahmer: A Serial Killer Speaks (2017). These stay movie cards in their library; their posters, details and refreshes come from the TV entry, with no seasons or episodes created. raven scores how sure it is of each result, from 0 to 100, by its title, its year, how well it fits the files on disk (their episodes, or a movie's length) and its popularity, and lists them best first; among equals, the results a library's type prefers, Japanese animation in an Anime library say, come first. A country typed after the title, `The Office (UK)`, picks that country's show rather than being searched for. The choice is kept by folder (or by file at the root of the folder its titles sit in), so renames and re-downloads keep it, and nothing automatic replaces it. For a show, Fix match on its page or on any of its files moves every file under the show's folder, keeping their season and episode numbers. A library's page and its card say how many files are not matched. **Match again**, on a library's page or its row on the Libraries page, searches TMDB once more for every file still not matched, say after a rename or once TMDB lists a new show; Fix match choices stay.
- **AI lookup.** With `ANTHROPIC_API_KEY` set (raven's own key), each show folder or movie a pass leaves not matched gets one lookup by Claude, Haiku 5.5 unless `AI_MATCH_MODEL` says otherwise. It searches TMDB itself, without the year when the folder's is wrong, checks a show's episode titles against the files', and answers with a TMDB id and how sure it is. A sure answer matches the files, and the page says **Matched by AI** with the reason; an unsure one stays under **Not matched** as a suggestion to accept or fix. Each folder is asked once; **Match again** asks again only where it chose nothing, and a Fix match always wins. raven counts its lookups against `AI_DAILY_LIMIT` (200 by default; with the default model at `low` effort, at most about 20 cents a day), and the count starts again at midnight UTC. What the day's limit skips waits for the library's next pass (a scan, a change of its type or layout, a restart or **Match again**), not for midnight. A refused key, or a model or effort Anthropic turns down, stops the lookups until a restart. Claude is sent the library's type, the folder's name inside the library, up to 12 file names, what raven read from them and the searches it tried: never a full path, and nothing from Sporting events, YouTube videos or Other libraries. A locked library's names are sent too: the lock hides them from browsers, not from TMDB or the lookup. `/api/health` reports `metadata.ai` (`off`, `ok` or `failing`) and `aiRemaining`; the key never reaches the browser, the logs or the health check.
- **Release-date upgrade.** The first start after upgrading marks cached movies in Anime movies libraries for a metadata refresh, replacing regional re-release dates with original release dates. It keeps the current metadata until TMDB answers, preserves matches, edits and viewing data, and retries failures on the next daily sweep or restart. `TMDB_API_TOKEN` and network access are required; no manual database edit or rescan is needed. The known incorrect TMDB date for *Attack on Titan: THE LAST ATTACK* is corrected to its verified November 8, 2024 premiere, including on later refreshes.
- **Keeping fresh.** **Refresh details** fetches a movie or show again now, a show with its seasons. A sweep on start and every day refreshes movies and shows fetched more than 30 days ago, or 7 for those out in the last 90 or still airing. A file for an episode the stored season lacks has the season fetched again once, in case it has aired since. Movies and episodes with no file left, seasons and shows with nothing under them, people with no credits left (but for those whose page fetched their filmography in the last 180 days), and their pictures are cleared up.
- **TMDB's limits.** raven keeps to 20 calls a second with 4 in flight, waits out a 429, and gives each call 10 seconds. A wrong token (401) stops matching until a restart. `/api/health` reports `metadata`: whether TMDB is `off`, `ok` or `failing` (and why), and how many files wait to be matched. The token never reaches the browser, the logs or the health check.
- **Scores.** TMDB's score is always there. With `OMDB_API_KEY` set, IMDb, Rotten Tomatoes (critics) and Metacritic join it for movies and shows with an IMDb id, fetched as each is matched. A free OMDb key allows 1,000 calls a day; raven counts its own (`OMDB_DAILY_LIMIT`) and waits for midnight UTC, so a big library fills over a few days. OMDb has no Rotten Tomatoes or Metacritic score for a show, so a show gets them only from MDBList: with `MDBLIST_API_KEY` set, raven asks MDBList first for every movie and show, by TMDB id, and OMDb for a title MDBList does not know or could not answer, or for any title once MDBList's calls for the day are spent. Each keeps its own scores, and where both have one, MDBList's stands until its answer is a month old, so scores from an MDBList key that has gone away do not freeze. A free MDBList key also allows 1,000 calls a day, counted the same way (`MDBLIST_DAILY_LIMIT`, midnight UTC), and raven also keeps to MDBList's own count of the calls left, which a restart mid-day or another app on the account would otherwise overspend; a refused key, or a day MDBList reports spent, stops its calls until a restart or midnight. Scores missing or a month old are topped up in the background on start, after each matching pass and after each daily sweep, by the same rules, two titles at a time and on a queue of their own, so matching never waits for them. While a source whose calls are spent still has titles waiting, the top-up looks again a minute past midnight UTC. Three failed calls in a row end a round of calls. A title whose call fails is passed over until its source answers again, so titles that keep failing cannot hold up the rest. A top-up that asks and gets no answer at all tries again 15 minutes later, four titles further down the list; one that got answers leaves its failures for the next top-up. `/api/health` reports `metadata.omdb` and `metadata.mdblist` (`off`, `ok` or `failing`). Rotten Tomatoes' audience score has no free source and is left out. Each library's **Ratings shown** setting (TMDB, IMDb or Rotten Tomatoes) picks the score on its cards and the one **Highest rated** and **Lowest rated** sort by; where that source has none, TMDB's stands in. Requests shows the Metacritic score of each of its titles that is out, from the same keys: MDBList first, by TMDB id, for movies and shows alike, and OMDb only for a movie MDBList does not know or cannot be asked about, by the IMDb id TMDB's external ids give. A show is never asked of OMDb, which has no Metacritic score for one, so without MDBList a show has none. Each answer is kept in `upcoming_scores` and asked again three days on while a title has none and a month on once it has one, a title still to come is never asked about, two titles are asked about at a time across every request, and Requests keeps to MDBList's own limits as the libraries' top-up does and spends at most a quarter of `OMDB_DAILY_LIMIT` a day, so the libraries' scores still fill. A request waits two seconds at most (`SCORES_WAIT_MS`) for the scores it asked for; what lands later is there for the next.
- **Quick scan, Full scan and Update ratings.** Three buttons on a library's page and on its row on the Libraries page while the [admin lock](#admin-lock) is off. Each is the admin's, and each shows a spinner while it runs and turns into its own Cancel, in the same button (`Cancel quick scan`, `Cancel full scan`, `Cancel update ratings`), so there is no second button to find. While any of them, or **Scan intros and credits**, runs, the others wait. A full scan asked for while a background check or a refresh runs stops it and takes its place, since it covers everything they would do.
  - **Quick scan** (`POST /api/libraries/:id/quick-scan`, cancelled by `.../quick-scan/cancel`) reads only what is new: it lists the folders, reads the files the index does not know, adds them, and fetches the scores of the titles it added once they are matched. Its status line walks through `Looking through the folders`, `Indexing 1,364 of 1,366` and `Matching the new videos`. It does not read the files already indexed, so a video replaced under its own name waits for a full scan. Cancelling it stops the walk and the probes not yet started, and no scores are asked for.
  - **Full scan** (`POST /api/libraries/:id/scan`, cancelled by `.../scan/cancel`) reads every file again, and keeps its last finished time when it is cancelled.
  - **Update ratings** (`POST /api/libraries/:id/ratings`, cancelled by `.../ratings/cancel`) goes through the whole library for the movies and shows with no IMDb, Rotten Tomatoes or Metacritic score that neither score source has been asked for (TMDB's own vote is there from the match, so it does not count), and fetches their scores. A title the sources were asked about and had nothing for is not asked again. The titles go to the front of the top-up, each with a call to TMDB for its score alone. A title is done once the source that can answer it in full has: MDBList while its key is set and not refused, so a show OMDb answers on a day MDBList's calls are spent (with IMDb's score alone) waits for MDBList after midnight UTC; else OMDb; else TMDB. A title whose call failed is asked again 15 minutes after a try in which other titles answered, and 30 minutes or more after one in which none did; once the source that would settle it has failed on it for a day, with three failed tries at least 15 minutes apart, counted from scratch after each restart, the update gives the title up and it keeps the scores it had. With no score source and no working TMDB token, nothing could answer, so it asks for nothing. Pressed again while one runs, it adds the titles that have no rating since. While one runs or waits, a line under the scan's status says where it stands: `Updating ratings · 1,200 of 3,400` while it runs, and `Ratings: 1,200 of 3,400 · the rest after midnight UTC (daily limit)` or `Ratings: 1,200 of 3,400 · waiting for the ratings service` while it waits. The count includes the titles given up on, so it can jump, and under a daily limit it can stand still until midnight UTC while the other sources are still asked. The page reads the library every 5 seconds while it runs and once when a waiting one is due to start again; when it stops running, the library's listings are read again for the new scores and rating sorts. Cancelling it drops the titles it still waits on and keeps the scores already fetched.
  - What Update ratings asked for is kept in the database, so a restart carries on where it left off, and deleting the library drops it.
- **Reviews.** Up to ten reviews by TMDB members sit under a movie's or show's cast, newest first, each with the author's score as stars and **Read** for the whole review and a link to it on TMDB. They are shown as plain text, never as HTML. Rotten Tomatoes' critics' reviews have no public API, and raven has no reviews of its own yet.
- **People.** Each person in a cast and crew row links to a page with their photo, what they are known for, when and where they were born (and died), their biography, links to IMDb and TMDB, and their whole filmography from TMDB: every movie and show they are credited on, newest first, with the roles they played or the jobs they did. A title raven holds is marked **On raven** and links to its page; the rest link to TMDB, and a title only a locked library holds counts as one raven does not hold until the PIN opens it. Tabs split the filmography into Acting, Directing, Writing and Producing, a search narrows it, and appearances as themselves (talk shows, news, roles such as Self or Host) stay hidden until asked for, unless they are all there is. Year, Title and On raven sort the table. Credits raven keeps that TMDB leaves out are added to their titles. raven asks TMDB for a person the first time their page is opened by a browser that can see one of their titles; a person whose titles are all hidden from the browser is never looked up. The page waits up to 2.5 seconds, then shows the filmography as on its way and asks again 1.5 seconds after each answer until it is there. One fetch runs per person, two people at once with twenty more waiting; past that, the page is told the filmography is on its way and asks again once the line moves. A filmography is fetched again behind the page once it is 14 days old, and one TMDB could not give is not asked for again for 10 minutes. With no token, or with TMDB failing before a filmography was ever fetched, the page lists what raven holds of theirs, grouped by job, and says why.
- **Outbound calls.** These are raven's first: the container must reach `api.themoviedb.org`, `image.tmdb.org` and, with their keys, `www.omdbapi.com`, `api.mdblist.com` and `api.anthropic.com`.

This product uses the TMDB API but is not endorsed or certified by TMDB; every page showing its data says so, with TMDB's logo.

## Thumbnails

One JPEG per video, 480px wide, generated in the background after indexing and cached as `<data>/thumbnails/<id>.jpg`. The grid shows immediately and cards fill in as thumbnails land.

- ffmpeg seeks 10% into the file with `-ss` before `-i`, which jumps to the nearest keyframe through the container index instead of decoding up to the timestamp. Measured over SMB: 0.3s for a 1080p HEVC file, against 7.5s with the slow seek.
- The `thumbnail` filter picks the most representative of the next 24 frames, which avoids fades to black.
- HDR (PQ, HLG, Dolby Vision) is tone mapped to SDR with `zscale` + `tonemap`, so thumbnails are not grey and washed out. The Docker image's Debian ffmpeg has `zscale`; Homebrew's does not, so HDR thumbnails made on a Mac in development stay washed out (`/api/health` reports `tonemap`).
- Cost: roughly 0.3 to 1.7s per file (4K HEVC is the slow end) and 20 to 30 KB per image. A library of 3,600 files takes 15 to 50 minutes the first time with the default two workers, then only new or changed files are redone.
- A run that times out (a slow or sleeping NAS) stays pending and is retried on the next scan instead of being marked failed.

## Develop

From the repo root:

```bash
bun install
bun run dev:raven   # shared player build watcher, server on :8484 (watch mode, no scan on start) and Vite on :5175, proxying /api
bun run dev:raven:prod   # same, but no local server: Vite proxies /api to the Netlify site, which proxies it to Vhagar's public origin (a terminal without macOS Local Network access cannot reach the LAN one), so it reads and writes the production database
bun run dev:raven:vhagar   # same, but Vite proxies /api straight to Vhagar over the home network (its QuickConnect address), playing from it without Netlify
bun run dev:raven:db   # stop the local server first: replaces data/raven.db with a copy of Vhagar's (old one kept in data/backups), rewrites media paths to /Volumes and refreshes posters and thumbnails
bun run verify         # spellcheck, one command per script, dead code and dead CSS, lint (gale for the SCSS), format check, typecheck, tests, screen tests, build, Lighthouse and axe for every project
```

The dev server reads `apps/raven/.env`, the file the compose file reads, so `LIBRARY_PIN`, `ADMIN_PASSWORD` and the metadata keys work the same in development. Restart it after changing the file.

To run the web app against another raven, Vhagar's for one, without copying its database, set `RAVEN_DEV_API_ORIGIN` and start Vite alone:

```bash
RAVEN_DEV_API_ORIGIN=http://192.168.50.6:8484 bunx nx run @raven/web:dev
```

Vite then proxies `/api` there instead of to `http://localhost:8484`. It takes an http or https origin with no path. Set in the shell, it wins; set in `apps/raven/.env`, editing the line restarts Vite onto the new backend, and removing it goes back to the local server. Everything the page does lands on that raven: watched marks, progress, favourites and, with its admin lock off, edits and deletes. Video streams through the proxy too, unless that raven's `RAVEN_WEB_ORIGINS` lists Vite's origin.

`/design` shows the logo in each of its versions, the palette, every token, how each HTML element is drawn and every shared component. It is not in the side menu. Element styles live in `libs/raven/ui/src/styles/elements.scss`, written in `:where()` so a component's own class always wins. The logo's files are in `apps/raven/web/public/brand`, and the favicons beside them in `public`.

The player is built from `libs/raven/ui`, not copied into the web app. Both clients import its built exports and `@raven/ui/styles.css`. Its [library README](../../libs/raven/ui/README.md) documents peers, exports and tests. `dev:raven` also watches the library bundle.

Run a single target through Nx: `bunx nx run @raven/server:test`, `bunx nx run @raven/web:typecheck`, `bunx nx show project @raven/server`.

The server and core tests need `ffmpeg` and `ffprobe` on the PATH: the end-to-end suite encodes real clips and drives the API against them.

## Raven (macOS)

Raven is raven as a desktop app, for Apple Silicon Macs and 64-bit Windows. It is the raven web app in its own window, with the same pages, look, sign-in and library as the browser, plus what a browser cannot do. Every video plays through libmpv rather than the browser, so MKV, HEVC, Dolby audio, DTS and TrueHD all play as they are, with no remux or transcode. It keeps copies of your titles on the Mac to play with no server at all, and plays videos from your own disk under the same controls.

### Install it

Each release (`vX.Y.Z`) on the repo's [Releases page](https://github.com/codebend3r/maester/releases) carries six assets: `raven-player-<version>-arm64.dmg`, the same app as `raven-player-<version>-arm64.zip`, `raven-player-<version>-sources.tar.gz` (macOS's libmpv and every library it is built from), `raven-player-<version>-x64-setup.exe`, the same app as `raven-player-<version>-x64.zip`, and one `SHA256SUMS` over all of them. Pick the newest entry with three numbers, such as `v0.6.0`. The `vX.Y.Z.N` entries, the one marked Latest among them, are builds of each merge and carry no app.

On a Mac, Homebrew installs it too: `brew tap maester-tv/tap`, `brew trust maester-tv/tap`, `brew install --cask raven`, and `brew upgrade --cask raven` moves to the next release. On Windows, run the setup exe, which installs Raven for your account with no administrator and adds a Start menu shortcut (or unzip the zip anywhere and run `Raven.exe`); the installer is unsigned, so SmartScreen warns once. The release's install notes (`apps/raven/desktop/release/install-notes.md`) give both in full. On a Mac:

1. Download the dmg (or the zip) and `SHA256SUMS`, and check them in Terminal, in that folder: `shasum -a 256 -c SHA256SUMS --ignore-missing`. Each file you downloaded says `OK`.
2. Open the dmg and drag Raven to Applications (or unzip the zip and move Raven there).
3. Open it. Raven is signed with a Developer ID and notarized by Apple, so macOS opens it without asking you to approve it.

The app keeps its settings, resume points and downloads in `~/Library/Application Support/raven`.

### Using it

- **It is raven.** Browse, search, sign in and play as you do on the web. The app loads raven web from a page of its own on this Mac, `http://localhost:47484`, and passes `/api` on to the raven server in use. The one the app was built for is home, and every launch starts there. Settings' Servers section and the server switcher in the side menu's Manage group add, rename, remove and switch between your account's other servers, as on the web: the app checks a new address's `/api/health` for its id, and switches only to a server your account lists whose health answers that same id. A switch moves playback, downloads and the sidebar's pins with it, and pins on your other servers show beside home's, each with its server's name. Downloads from every server stay and play from Downloads at any time; a server's unfinished downloads go on only while it is the one in use. `raven://` links name the home server and open only while it is in use. Another app holding port 47484 stops Raven starting, and it says so.
- **Sign in** with the web app's own sign-in, which asks Supabase directly. The page hands its session to the app, which keeps it in memory only, so playback and downloads act as your account. After a relaunch the page signs in again by itself while its session lasts.
- **Locked libraries** stay unavailable. No client asks for the PIN: the page says a library is locked and offers nothing to open it, and Raven's own server calls carry whatever unlock cookie the page already holds.
- **Every title plays in mpv.** Play on a movie or an episode opens the native player, and prefers a finished download over the server. The player shows why a title will not play (signed out, waiting for approval, a locked library, gone from the server, server out of reach) instead of a blank window.
- **Without the server** the app shows Downloads, a download already playing and Settings, and goes back to the page you were on when the server answers again.

### Links

- **Open Link** (File menu, Command L) takes a `raven://play` link or a raven watch page's address. Following a `raven://play` or `raven://download` link from a browser does the same.
- The app opens links for its own server only: the origin it was built for, and any alias origins it was built with (a LAN address beside the public name, say). A link to any other server is refused, and nothing is fetched.
- With **Open videos in Raven** on in raven web's Settings, in each browser on a Mac where Raven is installed, the browser offers "Open in Raven" for videos it cannot play, and "Download to Raven" on a title's page. The browser asks before handing the link over. Inside the app, Download is always there and needs no link.

### Accounts in Raven

- **Your account follows you.** A download's plays and resume spot are tagged with the account signed in when the title was opened, or the last account to sign in while none is, and are sent only under that account's token, so another account signing in on the same Mac never sends them. A title left playing while another account signs in stays the first account's to the end.
- **Playback.** A server title plays through a small relay inside Raven that listens on this Mac's loopback address only. mpv asks the relay for each range, subtitle file and seek, and the relay adds a short-lived media ticket for that one title, renewing it every four minutes, so a film plays and seeks past the server's five-minute ticket with no new sign-in. If your access is removed, the next request fails and the player says "Your access to raven was removed." Away from home, when a file's bitrate is over the server's remote limit, Raven plays the server's transcode at that size instead of the original, so it can still seek. Downloads always keep the original file.
- **Downloads** use a ticket per fetch run, subtitles first. The server's downloads mint at most 16 tickets in five minutes, so a long queue waits its turn rather than failing. A sign-in that ends or is removed stops the running files and keeps their bytes; sign in again and Retry.
- **Logs** hold none of it: no password, email, token, ticket or relay secret.

### Downloads

- **Download:** inside the app every movie, episode, season, show and saga page offers it beside Play. Raven asks first: what you are downloading, how many files and how big, and how much the disk has free. A title in a locked library says so and is not downloaded. Raven leaves at least 2 GB of the disk free, and says so instead of offering Download when the files will not fit. Nothing is queued before you choose **Download**, and a file already on the Downloads page is skipped.
- **What is kept:** the server's original file, the same bytes Raven streams, and its subtitle files. They live in `~/Library/Application Support/raven/downloads`, a folder per title, and the list of them in `downloads.json` beside it. Settings, Downloads, **Show in Finder** opens the folder; you cannot pick another one yet.
- **The Downloads page**, from the side menu (its badge counts what is queued or downloading), lists every file, newest first, with a show's or saga's files together in play order, and the disk's free space. Each row offers **Play** once the file is whole, **Pause** or **Resume**, **Retry** after a failure, a **Delete once watched** switch and **Delete**; the header has **Pause all** and **Resume all**. Two files download at a time. A download picks up where it stopped after a quit, a sleep or a dropped connection: when the server cannot be reached, its files wait, and Raven tries again every five minutes, at launch and after a sleep.
- **Playing a download** uses the native engine, with resume, track picks, and Next for the rest of its show or saga. The player says "Downloaded from raven". A title you streamed partway opens where the server had it when you downloaded it.
- **Delete once watched** deletes a download ten minutes after it counts as watched (the library's **Watched at**), and the row counts down: "Deletes in 7 minutes". Quit before then and the clock carries on at the next launch, or deletes at once when the ten minutes have passed. It never deletes a title while it plays, or while you are in the middle of it. Turned on for a title already watched, it starts the ten minutes then. The ask's checkbox starts from your last choice, which Settings, Downloads also sets.
- **What reaches the server:** that you played a download and where you stopped, as plays and progress reports, as streaming sends them, so Continue watching, History and the watched marks come out right. Raven sends them a couple of seconds after each save while the server answers, at launch, whenever the app reads the list of downloads (Downloads, Settings and the badge) or an account signs in, and every five minutes while anything waits. Before it deletes a download it gives the server two seconds to hear what was watched, and what the server has not heard yet is kept until it does, unless the server no longer has the title. History dates the play when the server hears of it, not when you watched.
- **Where the bytes come from:** when the server lists media origins (`RAVEN_MEDIA_ORIGINS`), Raven fetches 256 KB from each and picks the one that answers best, preferring `lan` over `public` when they are close, as the browser does; it then fetches with a media ticket for that one file. When it lists none, or none answers, Raven fetches from the server's own address with an account ticket. The page never sees a media origin or a ticket.
- **Deleting:** **Delete** on a row and **Delete all downloads** in Settings delete the files from the disk.
- **Upgrading** from a Raven that kept a list of servers keeps the downloads of any whose address matches this build's server or an alias; downloads from other servers are not played from any more.

### This computer

Settings, This computer, picks how sound leaves the Mac:

- **Speakers or TV (PCM, up to 7.1)**, the default: everything is decoded and mixed for the output.
- **Receiver passthrough:** the formats your receiver decodes go to it as they are. On macOS that is Dolby Digital (AC3) and DTS core; TrueHD, DTS-HD MA and E-AC3 still play as PCM. The receiver then sets the volume.
- **Headphones**, with spatial audio for AirPods.

The output device is the system's unless you pick one.

### Diagnostics

- **Logs** are in `~/Library/Logs/raven` (Help, Show Logs): `raven.log`, rotated through `raven.log.1` to `raven.log.4` at 1 MB each. They record launches, what kind of thing was opened (`open file .mkv`, `open server title 7 on raven`), refusals, mpv's warnings and errors, and the budget marks (`raven-launch-ms`, `raven-memory-idle-mb`, `raven-quit-ms` and the rest). Every line is redacted before it is written: no cookie values, PINs, passwords, request bodies, file paths, file names, tokens, tickets, relay secrets or email addresses. The log can name your server (`open server title 7 on raven`) and the titles of your downloads, so read it before you attach it to a public issue.
- **Crash reports** stay on the Mac, in `~/Library/Application Support/raven/Crashpad` (Help, Show Crash Reports). Nothing uploads them.
- **Copy Diagnostics** (Help) puts six lines on the clipboard for a bug report: Raven's version and whether it is packaged, the macOS version, the Electron, Chromium and Node versions, the mpv and FFmpeg versions (or why the video engine is unavailable), hardware decoding, and the display's refresh rate and EDR headroom. It holds no paths, file names, server addresses or cookies.

Nothing leaves the Mac unless you send it.

### Updates

Once a day at launch, Raven asks GitHub for the repo's releases and looks for a newer full release (`vX.Y.Z`, not a draft or a prerelease) with this platform's app attached (the dmg on a Mac, the setup exe on Windows). GitHub lists the releases by tag name, so a run of `vX.Y.Z.N` builds can push the app's release off the first page; Raven reads up to five pages of 100. It says this is the newest release only when it found that release in what it read; when GitHub listed none with the app, it says so instead. It sends nothing else, and installs nothing. A newer release shows a toast, "Raven X.Y.Z is out. Settings has what's new.", and Settings, Updates offers **See what's new** (the release page). Check for Updates in the Raven menu and **Check now** in Settings, Updates, check at any time; turn off **Check for updates once a day** there to stop the daily check. Raven does not update itself: download the new release and install it over the old one.

### Build it

From the repo root, on an Apple Silicon Mac, with the CI-built libmpv and addon in `libs/raven/mpv/resources/darwin-arm64` (see the [library README](../../libs/raven/mpv/README.md); they are built in CI, not on a laptop).

The app builds `@raven/web` first and serves that build, so there is one UI. The server it talks to is fixed at build time:

- `RAVEN_DESKTOP_SERVER_ORIGIN` is the raven server's address. Unset, the app points at raven's public origin, `https://raven-player.synology.me:8443` ([Remote access](#remote-access)), so a viewer who signs in sees the same library and picks up where the web left off, at home or away. An install from before this, set up for the Netlify address, keeps its downloads and its last account. Set it to `http://localhost:8484` to build against a local `bunx nx run @raven/server:dev`.
- `RAVEN_DESKTOP_LINK_ORIGINS` is an optional comma separated list of other origins whose `raven://` links name the same server, such as a LAN address. Links from the web app's Netlify site (`https://raven.maester.tv`, and `https://raven-player.netlify.app`, which still serves it) are accepted for the default server without it.

An unpackaged `dev` run reads both from the environment too, so a different server needs no rebuild.

```bash
RAVEN_DESKTOP_SERVER_ORIGIN=https://raven.example.synology.me:8443 bunx nx run @raven/desktop:dev   # builds, then runs electron . (unpackaged)
bunx nx run @raven/desktop:make           # the app (signed ad hoc without RAVEN_SIGN_IDENTITY), its dmg and zip, under apps/raven/desktop/out
bunx nx run @raven/desktop:audit:bundle   # every Mach-O arm64, signed, linked only inside the app
bunx nx run @raven/desktop:smoke:packaged # launches the packaged app, waits for its marks, quits it
bunx nx run @raven/desktop:e2e            # Playwright against electron .
```

`smoke:packaged` runs the packaged app as a person would, with your own `~/Library/Application Support/raven` and `~/Library/Logs/raven`, and refuses to start while another Raven runs. In the PR checks, the `🎬 Build Raven Mac app` job runs `make`, `audit:bundle` and `smoke:packaged` and uploads the app as `raven-player-darwin-arm64-<sha>`. `🎬 E2E Raven Mac desktop` runs `e2e` on main, once the PR merges, on the native pieces the PR's checks built.

### Release it

1. Cut the release with the `version-bump` skill, with `--push`: one `Release vX.Y.Z` commit and its tag, pushed together. The tag runs `release.yml`, which makes the GitHub release from the commit log, and `desktop-release.yml`, which builds, audits and smoke-tests Raven, waits for that release, attaches the dmg, the setup exe, the two zips and the sources, writes one `SHA256SUMS` over them, and appends the install notes (`apps/raven/desktop/release/install-notes.md`) once. A re-run replaces the assets and leaves the notes. Only a three-number tag (`v0.6.0`, `v0.6.0-rc.1`) runs it; a `vX.Y.Z.N` build tag never does.
2. A pull request that touches the release's files (the workflow, the shared native build action, `forge.config.ts`, `src/build/` or `release/`) runs `desktop-release.yml` as a dry run, which builds the assets as a workflow artifact and never publishes. So does a run from the Actions tab.
3. Dispatching that dry run on `main` before tagging builds what the tag will, at the old version (the tag builds the Release commit, which carries the new one, and checks the tag against it), so a broken release shows before the tag exists. It does not make the tag's build faster. Both workflows restore the libmpv source build (`@raven/mpv:fetch:libmpv`, an Nx cached target) from the Nx remote cache on Balerion (`scripts/nx-cache/README.md`), through the `nx-remote-cache` step after each checkout, which hands Nx the cache only when Balerion answers. The `.nx/cache` fallback saves nothing: Nx keeps its local cache in `~/.nx/<workspace id>/cache`, and even moved to `.nx/cache` with `NX_CACHE_DIRECTORY` it is found only through a database named for the machine, so the next runner misses it. So when the remote cache is down or holds no entry, every `🎬 Build Raven Mac native` job and every release build compiles libmpv from source, 11 to 14 minutes on recent runs, well inside the release job's 150 minutes. A hit needs the same inputs (the source lock, the patches, the build scripts, node-addon-api's version and the Xcode version).

## raven app (iPhone, iPad, Apple TV, Android TV)

raven app is raven on iPhone, iPad, Apple TV, Android TV and Android phones: browse the libraries, search, resume, play, and mark watched and favourite. Managing a library stays in the web app. It is `@raven/app`, an Expo app on `react-native-tvos`; its [README](app/README.md) covers how it plays, its Settings, the dev loop and the device checklist. Store builds go to TestFlight (`bun run app:testflight:ios`, `bun run app:testflight:tvos`) and, as App Bundles signed with the upload key, to Google Play (`bun run app:play:android-tv`, `bun run app:play:android`). Without them, an Apple device installs it from Xcode with a free Personal Team, and an Android TV sideloads the APK, as below.

### What you need

- A Mac with Xcode in `/Applications/Xcode.app`, CocoaPods and watchman: `brew install cocoapods watchman`. Prebuild runs `pod install`, and watchman keeps Metro, the bundler a debug build loads from, serving your latest change; `start` stops at once without it.
- Node 22.18 or newer, and an Apple ID for the Personal Team.
- For Android TV: Android Studio, its SDK as `ANDROID_HOME` and its bundled JDK as `JAVA_HOME`, as the [app README](app/README.md#what-you-need) sets them. `adb` is in the SDK's `platform-tools`.

### Which server

The app's home is raven at its public origin, `https://raven-player.synology.me:8443` ([Remote access](#remote-access)), as the desktop's is, fixed in the build and always first on the list; it signs in there with the same Supabase account as the web. It never asks for the PIN, and a locked library stays unavailable.

The account's other servers ([Several servers](#several-servers)) follow home on every device: **Settings → Servers** lists them, the one in use marked, adds one by its address (asked for its `serverId` on its open `/api/health` first), and renames or removes the account's own, so a server added on the web shows here and the other way round. With two or more, the iPad's side menu, the iPhone's More sheet and the TV's side menu on Home name the servers to switch to; a switch opens that server's Home, and its Libraries lists only its own libraries. Each library's card on Libraries has **Pin**, and the same menus list the account's pins on every server, each with its server's name in very small type while there are several; a pin on another server switches to it as it opens. Home's rows follow the pins on the server in use, or show every library while there are none there. The list is kept on the device too, with the server last used, so away from the network the app opens on it and its downloads still play. A server that leaves the account's list (removed on another device) sends the app back home; its downloads stay on the device, kept under its id, until the account changes. A release build reaches https servers only, as it does home.

A release build reaches that HTTPS address only. Development builds may use plain HTTP for Metro and for the end to end fixture. The fixture build sets `APP_VARIANT=development` and `EXPO_PUBLIC_RAVEN_BYPASS_ORIGIN=http://127.0.0.1:8490`, which skips account sign-in on that accountless server and starts at its PIN.

### Install it on iPhone, iPad and Apple TV

1. Generate the native project, from the repo root: `bunx nx run @raven/app:prebuild:ios` for an iPhone or iPad, or `bunx nx run @raven/app:prebuild:tvos` for an Apple TV. Both write `apps/raven/app/ios`, so generate it again when you switch.
2. Open `apps/raven/app/ios/raven.xcworkspace` in Xcode. In Xcode's Settings, Accounts, add your Apple ID; it becomes your Personal Team. In the `raven` target's Signing & Capabilities, keep Automatically manage signing on and pick that team. A prebuild writes the project afresh, so pick the team again after each one. If Xcode says the bundle identifier `tv.maester.raven` is not available, another team has it: give it one of your own there.
3. In Product, Scheme, Edit Scheme, set Run's Build Configuration to Release, so the app carries its own bundle and needs no Metro.
4. Connect the device. An iPhone or iPad by cable; turn on Developer Mode in its Settings, Privacy & Security when it asks. An Apple TV pairs over the network: on the TV open Settings, Remotes and Devices, Remote App and Devices, then pick it in Xcode's Window, Devices and Simulators and type the code it shows.
5. Pick the device as the destination and choose Product, Run. The first launch may refuse an untrusted developer: trust your Apple ID in the device's Settings, General, under device management.

If the build stops at bundling because it cannot find `node`, write `export NODE_BINARY=<the path that command -v node prints>` into `apps/raven/app/ios/.xcode.env.local`.

A Personal Team's profile lasts 7 days, and then the app no longer opens. Reinstall it each week: connect the device and choose Product, Run again. Installing over it keeps its servers, sign-ins and settings. A free team keeps at most three of its apps on a device at once.

### Install it on Android TV

1. Build the APK from the repo root, with `ANDROID_HOME` and `JAVA_HOME` set: `bunx nx run @raven/app:build:android-tv`. It generates `apps/raven/app/android` first and writes `android/app/build/outputs/apk/release/app-release.apk` under the app. It is signed with the generated project's debug key, so it needs no account.
2. On the TV, turn on Developer options (press the build number in Settings' About seven times), then network debugging in them.
3. Connect and install, from the repo root:

   ```bash
   $ANDROID_HOME/platform-tools/adb connect <tv>:5555
   $ANDROID_HOME/platform-tools/adb install -r apps/raven/app/android/app/build/outputs/apk/release/app-release.apk
   ```

   The TV asks to allow the connection the first time. A TV that offers Wireless debugging instead pairs first with `adb pair` and the address and code it shows. `-r` replaces an installed raven and keeps its servers and settings.

A sideloaded APK has no expiry: reinstall only to update it.

### Test it end to end

Which features each raven app's end to end suite covers, and where the gaps are, is a table of its own: [End to end coverage, app by app](docs/e2e-coverage.md), and Wren's apps have theirs: [Wren's end to end coverage](../wren/docs/e2e-coverage.md).

The Maestro flows in `apps/raven/app/e2e` sign in to a real raven server, then browse, search and play it. That server comes from the repo with a fixture library:

```bash
bunx nx run @raven/server:serve:fixture
```

It encodes two short clips with ffmpeg into a temporary folder, a film and an episode, both in open libraries, matches both against a fake TMDB, and listens on `http://127.0.0.1:8490` until you stop it, when it deletes the folder. Once its libraries are scanned it prints `raven fixture server ready at http://127.0.0.1:8490`.

With it running, build the development variant (plain http to the loopback needs it), install it on a booted iPhone simulator and run the flows, which need [Maestro](https://maestro.mobile.dev) (`brew tap mobile-dev-inc/tap`, then `brew install mobile-dev-inc/tap/maestro`):

```bash
APP_VARIANT=development EXPO_PUBLIC_RAVEN_BYPASS_ORIGIN=http://127.0.0.1:8490 bunx nx run @raven/app:build:ios
xcrun simctl install booted apps/raven/app/build/ios/Build/Products/Release-iphonesimulator/raven.app
bun run app:e2e
```

Maestro's driver installs only on iPhone and iPad simulators, so those flows run on an iPhone and again on an iPad, while an XCUITest presses the Siri Remote's buttons on Apple TV (the [app's end to end notes](app/docs/end-to-end.md) have its steps). On Android TV Maestro drives the emulator with the remote's keys (`bun run app:e2e:android-tv`, with steps there). In the PR checks, four jobs build on their own runners and upload what they built: `🎬 Build Raven Apple TV`, `🎬 Build Raven iPhone`, `🎬 Build Raven Android TV` and `🎬 Build Raven Android phone`. No flow runs on a PR. Once the PR merges, the push to main downloads those builds and runs `🎬 E2E Raven Apple TV`, `🎬 E2E Raven iPhone`, `🎬 E2E Raven iPad` (on the iPhone's build), `🎬 E2E Raven Android TV` and `🎬 E2E Raven Android phone`, each against a fixture server of its own. [CI jobs](../../docs/ci-jobs.md#where-the-end-to-end-tests-run) has the detail.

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
  app/           @raven/app: raven app, the Expo app on react-native-tvos for iPhone, iPad, Apple TV,
                 Android TV and Android phones: routes, screens, layouts per platform, the player, e2e flows
  vega/          @raven/vega: Raven on Fire TV's Vega OS (its own notes in vega/CLAUDE.md)
  splash/        @raven/splash: maester.tv, Maester's home and the pages for Raven and Wren
  supabase/      @raven/supabase: Supabase Auth configuration, migrations, seed and database tests
  docs/          which app plays which video, and end to end coverage app by app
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
  top-shelf/     @raven/top-shelf: the Apple TV's Top Shelf for raven and Wren
  wren/, wren-native/  Wren's shared words, models and React Native pieces
```

raven app imports `@raven/core` and `@raven/ui/headless` and answers the direct-play check from its own tables, one for AVPlayer on Apple devices and one for ExoPlayer on Android TV, since React Native has no `canPlayType`.

## Configuration

| Variable                      | Default                        |                                              |
| ----------------------------- | ------------------------------ | -------------------------------------------- |
| `PORT`                        | `8484`                         |                                              |
| `HOST`                        | `0.0.0.0`                      | The address the server listens on            |
| `DATA_DIR`                    | `./data` (`/config` in Docker) | SQLite index and thumbnail cache             |
| `WEB_DIR`                     | unset (`/app/web` in Docker)   | Built web app to serve; unset in development |
| `BROWSE_ROOT`                 | `/` (`/media` in Docker)       | The folder picker never goes above this      |
| `SCAN_ON_START`               | `true`                         | Quick-scan every library on boot             |
| `RAVEN_LOG_REQUESTS`          | `false` (`true` in `bun run app:server`) | Log a line for every request: method, path (never the query, which can hold a ticket), status and milliseconds |
| `QUICK_SCAN_INTERVAL_MINUTES` | `10`                           | Check the libraries that refresh automatically but no watch hears of (a network share) this often; `0` turns the timer off. Full scans run only on demand |
| `HERO_COUNT`                  | `10`                           | The most titles Home's hero takes turns with. Read at start, so a change needs a restart |
| `PROBE_CONCURRENCY`           | `4`                            | Parallel ffprobe runs during a scan          |
| `HW_ACCEL`                    | `auto`                         | `auto`, `vaapi`, `videotoolbox` or `none`: how transcodes encode. `auto` tries VideoToolbox on a Mac and VAAPI when the render node exists, after a test encode; else libx264. Settings, Playback can override it without a restart |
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
| `OMDB_API_KEY`                | unset                          | OMDb's key, for IMDb, Rotten Tomatoes and Metacritic scores |
| `OMDB_DAILY_LIMIT`            | `1000`                         | OMDb calls a day                             |
| `MDBLIST_API_KEY`             | unset                          | MDBList's key, for Rotten Tomatoes and Metacritic scores of shows too |
| `MDBLIST_DAILY_LIMIT`         | `1000`                         | MDBList calls a day                          |
| `FANARTTV_API_KEY`            | unset                          | fanart.tv's personal key, for artist backgrounds; unset leaves fanart.tv out |
| `THEAUDIODB_API_KEY`          | TheAudioDB's free key (`123`)  | TheAudioDB's key, for artist backgrounds; a paid one lifts the 30 calls a minute |
| `ANTHROPIC_API_KEY`           | unset                          | raven's own Anthropic key, for the [AI lookup](#metadata) of what matching leaves; unset turns it off |
| `AI_MATCH_MODEL`              | `claude-haiku-5-5`             | The model the AI lookup asks                 |
| `AI_MATCH_EFFORT`             | `low`                          | How hard it thinks: `low`, `medium`, `high`, `xhigh` or `max` |
| `AI_DAILY_LIMIT`              | `200`                          | AI lookups a day                             |
| `TRANSCODE_CACHE_GB`          | `20`                           | GiB of tracks converted to AAC (`/api/media/:id/transcode`) kept under `DATA_DIR/transcodes`; past it the least recently served go first, swept at start and every 6 hours |
| `DEVICE_DOWNLOAD_CACHE_GB`    | `300`                          | GiB of MP4 copies made for [device downloads](#device-downloads) kept under `DATA_DIR/device-downloads`; past it the least recently served go first |
| `LOUDNESS_SCAN`               | `on`                           | Measure the loudness (EBU R128) of music tracks whose tags carry no ReplayGain, in the background, giving way to playback, for their track and album gains; `off` stops it |
| `LASTFM_API_KEY`, `LASTFM_API_SECRET` | unset                | raven's Last.fm API account, for scrobbling; both set turn Last.fm on, either missing leaves it off. Each account links its own Last.fm, and ListenBrainz needs no server key. Never logged |
| `LIBRARY_PIN`                 | unset                          | The PIN that opens locked libraries          |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `RAVEN_WEB_URL` | unset | All three valid turn [accounts](#accounts) on (`ready`). Origins; HTTPS except on loopback; the key is a publishable one, never a service-role key. None set is `off`; some set is `unavailable`. `RAVEN_WEB_URL` is also the site whose function checks [Remote access](#remote-access) from outside |
| `RAVEN_ACCOUNTS`              | unset                          | Exactly `off`, with the three above unset, reopens a server that once enforced accounts to anonymous viewers. A security rollback; it logs a warning on every start |
| `RAVEN_ADMIN_EMAIL`           | `admin@maester.tv`             | The address a suspended account is told to email; one that is not an address falls back to the default, with a warning |
| `ADMIN_PASSWORD`              | unset                          | Turns the [admin lock](#admin-lock) off on a server without accounts; 10 characters or more, mixing cases, a digit and a symbol. Unset or weaker, the lock stays on. With accounts `ready` it does nothing |
| `RAVEN_MEDIA_ORIGINS`         | unset                          | Where the browser may fetch media from, best first: `kind:url` entries, comma separated, `kind` being `lan` or `public`. https only, with no path; `http` is for `localhost`. Admin's [Remote access](#remote-access) adds its public origin after these. On a server without accounts it needs `RAVEN_MEDIA_SECRET` |
| `RAVEN_WEB_ORIGINS`           | unset                          | Web app origins allowed to call raven cross-origin: the media routes, and the JSON API with a Bearer (never credentials). One `*` is allowed, in the first hostname label only, anywhere in it, standing for one or more characters other than a dot (`https://deploy-preview-*--raven-player.netlify.app`); `http` is for `localhost` |
| `RAVEN_MEDIA_SECRET`          | unset                          | Signs the media tickets of a server without accounts: 32 random bytes or more, base64. Rotating it ends every ticket. With accounts `ready` it signs nothing, opens nothing and is not warned about |
| `RAVEN_PROXY_SECRET`          | unset                          | The secret Netlify's signed `/api` proxy and the [Remote access](#remote-access) check share with raven: 32 characters or more, shorter counts as unset. Without it every Netlify visitor counts as Netlify's address and no reachability check is made |
| `RAVEN_TRUSTED_PROXIES`       | unset                          | The proxies whose `X-Forwarded-For` raven believes, comma separated addresses or CIDR ranges; a malformed entry stops the server. Unset, raven believes no header |
| `RAVEN_DEPLOY_SLOT`           | unset                          | `blue` or `green`, set by `docker-compose.vhagar.yml` for a [release without downtime](#releases-without-downtime); unset, the server runs alone |
| `SECRETS_DIR`                 | `/run/secrets`                 | The folder whose files, one per variable, are laid over the environment at start (see [Secrets](#secrets)) |
| `SONARR_VERMITHOR_URL`, `SONARR_VERMITHOR_API_KEY`, `RADARR_VERMITHOR_URL`, `RADARR_VERMITHOR_API_KEY` | unset | The Sonarr and Radarr that requested shows and movies go to; a kind without both is not requested |
| `REQUEST_MOVIE_FOLDER`, `REQUEST_SHOW_FOLDER` | `/Meleys/Movies`, `/Vermithor/TV` | The folder whose letter folders a requested movie or show is added under |
| `REQUEST_QUALITY_PROFILE`     | `HD-1080p`                     | The quality profile a requested title is added with, by name |
| `REQUEST_DAILY_LIMIT`         | `10`                           | Requests an account may make in 24 hours; the owner is not held to it |

## Not there yet

- Library view settings (sort, view, grouping, Home pin) are one set for everyone; per-account library preferences are a later change.
- Picture subtitles (PGS, VobSub) would need burning in or OCR.
- On VAAPI, HDR is converted to BT.709 on the GPU rather than tone mapped. That suits HLG; HDR10 (PQ) comes out flat.
- No QSV; Intel GPUs go through VAAPI.
- Raven plays from one server, the one it was built for: there is no way to add another, and no embedded server or local library.
- Raven keeps its downloads in its own data folder, with no way to pick another.
- Raven runs only on Apple Silicon Macs and 64-bit Windows: no Intel Macs or Linux yet.
- Raven cannot update itself: each release is downloaded and installed over the old one.
- raven app has no App Store build: Apple devices install it through TestFlight, or from Xcode and reinstall it weekly; its Google Play App Bundles are uploaded by hand in Play Console, and an Android TV can sideload the APK.
- raven app's other known gaps are in its [device notes](app/docs/device-checklist.md#known-gaps).
