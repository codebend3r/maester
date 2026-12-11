# Run it with Docker

Part of [Raven's README](../README.md).

1. Edit the volumes in `apps/raven/docker-compose.yml` so each media folder is mounted read-only under `/media`.
2. Copy `.env.example` to `.env` beside the compose file and set `ADMIN_PASSWORD`: adding a library, like anything else that changes Raven, needs the [admin lock](admin-lock.md) off, and only the password turns it off. For posters and details in Movies libraries, set `TMDB_API_TOKEN` too (see [Metadata](metadata.md)); without it Raven works as before.
3. From `apps/raven/`, `docker compose up -d --build`. The image builds from the repo root, where the workspace's `bun.lock` lives.
4. Open `http://<host>:8484`, turn the admin lock off at the foot of **Settings** with that password, choose **Add library**, and pick folders under `/media` with the folder browser.

Deleting a video from the app removes the file, so leave `:ro` off any mount where that should work. On a read-only mount the app keeps the video and says why. Deleting needs the [admin lock](admin-lock.md) off, which needs `ADMIN_PASSWORD` in `.env`.

The index and thumbnails live in `./data` (mounted at `/config`). The image runs as the unprivileged `node` user (1000:1000); on a Synology, set `user:` in the compose file to the owner of `./data`.


## Coming from weirwood

Raven was called weirwood. Its database is now `raven.db`, and the server renames a `weirwood.db` it finds in the data folder, with its `-wal` and `-shm` files, the first time it starts. To move a running weirwood container over:

1. `docker compose down` in `apps/weirwood/`.
2. Move `apps/weirwood/data` to `apps/raven/data`, and copy your media volume lines from `apps/weirwood/docker-compose.yml` into `apps/raven/docker-compose.yml`.
3. `docker compose up -d --build` in `apps/raven/`.

The player forgets its volume and mute setting once, since the browser now keeps it under Raven's name.
