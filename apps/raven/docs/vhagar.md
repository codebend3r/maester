# Running on Vhagar

Part of [Raven's README](../README.md).

Raven runs on Vhagar, the NAS with an Intel GPU, from `docker-compose.vhagar.yml`, which lives there as `/volume1/docker/raven/docker-compose.yml`. Every NAS's share is mounted read-write under `/media/<nas>`: Vhagar's own share directly, the other five through the cifs mounts Vhagar already has of them in `/volume1/Vhagar/`. Each share also holds folders for the others, so pick a library's folders inside one share rather than a whole share.

Merges to `main` deploy themselves:

1. The main smoke test builds the image with the merge's build version (`X.Y.Z.N`, the tag it gets), checks `/api/health`, and pushes it to `ghcr.io/codebend3r/raven` as `latest`, as the version and as the commit. Every merge publishes, even one that left Raven's code alone, since the version it carries is the one Raven's side menu shows.
2. On Vhagar, DSM's Task Scheduler runs `vhagar-update.sh` (there as `update.sh`) as root every five minutes. It pulls `latest`, and when that is not the image the live instance runs, copies the index to `backups/<time>/` with sqlite3's online backup (the last five are kept) and releases it with no downtime (below). It writes what it did to `update.log`.

Nothing on Vhagar takes instructions from GitHub, and GitHub holds no NAS credentials: Vhagar only pulls a public image.

To set the task up, in DSM: **Control Panel → Task Scheduler → Create → Scheduled Task → User-defined script**. Name it `raven update` and run it as `root`; on **Schedule**, run daily, every 5 minutes, from 00:00 to a last run time of 23:55 (left at 00:00, it runs only just after midnight); on **Task Settings**, the script is `bash /volume1/docker/raven/update.sh`. DSM asks for your password, as it does for every task that runs as root.

## Releases without downtime

Raven runs on Vhagar as two instances of the image, `raven-blue` and `raven-green`, behind a small nginx, `raven-proxy`, which owns port 8484 (`vhagar-proxy.conf`, there as `proxy.conf`). `live.conf` beside it names the live slot, and every new request goes there. A release never stops what someone is watching or hearing:

1. `update.sh` starts the new image in the slot that is not live and waits for its `/api/health`. A build that never answers is stopped again and the live slot carries on.
2. It names the new slot in `live.conf` and reloads nginx. Old workers finish the requests they carry; new ones send new work to the new slot.
3. It writes `data/draining/<slot>` for the old slot (`Draining`, `server/src/deploy/draining.ts`). The old instance ends its event streams, whose clients reconnect through the proxy to the new one, and stops starting work of its own (the boot's steps, watches and quick scans, the daily sweep, loudness, scrobbles), so the two never do it twice.
4. It keeps answering whatever only it holds in memory. Every account ticket, HLS capability and HLS session id an instance mints starts with its slot's mark (`B` or `G`, `markedBySlot` in `server/src/deploy/deploySlot.ts`, set by `RAVEN_DEPLOY_SLOT`), and the proxy sends a request carrying one back to that slot. So a film or a song that started before the release plays on from the instance it started on. Each slot keeps its HLS folder apart (`data/hls/<slot>`), so the new one never clears the other's.
5. Once nothing has reached the old slot for a quarter of an hour (no connection from the proxy, counted every 30 s), or after 12 hours, an account pass's life, `update.sh` stops it. A ticket of its used after that meets the live slot through the proxy's fallback, which refuses a ticket it never minted, and the player mints a new one, as after a restart.

A run cut short mid-drain (a reboot) finishes the drain on its next run. A live slot that is not running (a start that failed because a share's mount did not answer, a container stopped by hand) is started again by the next run, within five minutes. The first run on a box that still has the single `raven` container moves it to the pair: that once, the port changes hands between the old container and the proxy. To set it up, copy `docker-compose.vhagar.yml`, `vhagar-update.sh` and `vhagar-proxy.conf` to `/volume1/docker/raven/` as `docker-compose.yml`, `update.sh` and `proxy.conf`, and run `update.sh`. A box whose `raven_default` network was made before the compose file fixed its subnet stops the single container and removes that network first (`docker rm -f raven`, `docker network rm raven_default`), since the slots' addresses must lie in it.

A migration runs as the new instance starts, while the old one still serves on the schema it knew, so a migration must leave the tables the previous release reads working: add columns and tables, and remove what the previous release reads only in a later release.

## The index on its own drive

The index, `raven.db`, is on an NVMe drive in Vhagar's M.2 slot, since its reads waited on the hard disks whenever it was not in memory. `data/raven.db` is a link to `/mnt/raven-db/raven.db`, and the compose file binds `/mnt/raven-db` at the same path, so the link reads the same inside a slot and outside. Everything else in `data/` stays on the hard disks. A NAS whose `data/raven.db` is a plain file, such as Meleys, skips all of this.

- **The mount.** The drive is an ext4 one labelled `raven-db`, made by hand, since DSM offers no volume on it. Never make a storage pool or an SSD cache on it in Storage Manager: that erases it. `update.sh` mounts it, so after a reboot Raven is back within five minutes.
- **A missing drive.** The folder under the mount can hold nothing, so Raven fails to start rather than start an empty index, and `update.log` says why.
- **Backups.** The drive has no RAID behind it. `update.sh` copies the index to `timed-backups/` on the hard disks every six hours and keeps 28 copies, a week of them, beside the copy each release makes in `backups/`. If the drive dies, up to six hours of plays, progress and favourites go with it.

To put a copy back, on either NAS, pause the DSM task and stop both slots first (`docker compose stop raven-blue raven-green`). Then, in `/volume1/docker/raven`:

```bash
copy=timed-backups/raven-<time>.db    # or backups/<time>/raven.db
index=/mnt/raven-db/raven.db          # data/raven.db on Meleys, or to go on without the drive
rm -f "$index" "$index-wal" "$index-shm"
cp "$copy" "$index"
chown 1026:100 "$index"
```

Start the live slot and resume the task. With `index=data/raven.db`, the `rm` takes the link away and the index is a plain file on the hard disks again.

## Secrets

Container Manager and `docker inspect` show every environment variable a container has, and each ffmpeg Raven starts inherits them, so a key or password never goes in `.env` on a NAS. It goes in `/volume1/docker/raven/secrets/`, one file per variable, named after it and holding only its value: `secrets/ADMIN_PASSWORD`, `secrets/TMDB_API_TOKEN`. The compose file binds the folder read-only at `/run/secrets`, and the server lays each file over the variable of its name as it starts (`withSecretFiles` in `@shared/server`; `SECRETS_DIR` moves the folder), without putting it in its environment. `update.sh` makes the folder, owned by `crivas` and closed to everyone else; keep each file `600`. A folder or file Raven cannot read stops it from starting.

The secrets are `ADMIN_PASSWORD`, `LIBRARY_PIN`, `RAVEN_PROXY_SECRET`, `RAVEN_MEDIA_SECRET`, `RAVEN_SCAN_API_KEY`, `ANTHROPIC_API_KEY`, `TMDB_API_TOKEN`, `OMDB_API_KEY`, `MDBLIST_API_KEY`, `FANARTTV_API_KEY`, `THEAUDIODB_API_KEY`, `LASTFM_API_KEY`, `LASTFM_API_SECRET` and each `SONARR_*_API_KEY` and `RADARR_*_API_KEY`. What is not secret (origins, limits, languages, the Supabase URL and its publishable key) stays in `.env`, where it is easy to read.

To go back to an earlier build, set `image:` (in the compose file's `x-raven` block) to `ghcr.io/codebend3r/raven:<commit>` and run `update.sh`, which releases it as it would a new one; put `latest` back to follow `main` again. A copy of the index from before the build goes back as "The index on its own drive" says.

Without GitHub, the image can still be built on a Mac and loaded on Vhagar. Vhagar's docker has no buildx, which the Dockerfile needs. From the repo root:

```bash
docker buildx build --builder desktop-linux --platform linux/amd64 -f apps/raven/Dockerfile -t ghcr.io/codebend3r/raven:latest --load .
docker save ghcr.io/codebend3r/raven:latest | gzip -1 | ssh vhagar 'cat > /volume1/docker/raven/raven-image.tar.gz'
```

Then, on Vhagar, `sudo docker load -i /volume1/docker/raven/raven-image.tar.gz` and `sudo docker compose up -d` in `/volume1/docker/raven/`. Pause the task first, or its next run puts `latest` from GHCR back.
