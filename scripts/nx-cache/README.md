# Nx remote cache on Balerion

CI's Nx remote cache. Nx 24 speaks to any server that answers its HTTP cache protocol, and this
folder is one: Caddy on Balerion, the UGREEN NAS at `192.168.50.234`, reached from GitHub's
runners at `https://nx.maester.tv:8445`.

| File                 | What                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------- |
| `Dockerfile`         | Caddy 2.11.9 with the Porkbun DNS plugin (for the certificate) and WebDAV (for PUTs)  |
| `Caddyfile`          | The protocol: `GET` and `PUT` on `/v1/cache/<hash>`, each with the bearer token        |
| `docker-compose.yml` | The cache, and a second container that deletes entries not written for two weeks     |
| `.env.example`       | The token, Porkbun's API keys and the address; the real `.env` lives only on Balerion |

## How CI uses it

Every workflow that runs Nx carries `NX_CACHE_URL` (the repository variable) and
`NX_CACHE_TOKEN` (the repository secret) in its `env`. Nx reads neither: the `nx-remote-cache` action, the step right after each
checkout in a job that runs Nx, asks the cache for an entry with a five second limit, and only
when it answers does it set `NX_SELF_HOSTED_REMOTE_CACHE_SERVER` and
`NX_SELF_HOSTED_REMOTE_CACHE_ACCESS_TOKEN` for the rest of the job. That matters because Nx
fails a run outright when its remote cache is unreachable; with the check, a down NAS, router or
ISP makes CI slower, not red. The job's log then carries a warning naming the answer it got.

Local runs leave it alone and cache in `.nx/cache`, unless their environment carries the two
variables above. A Mac given both can fill it before a push. An Apple build's key names its Xcode's
version, so the Mac needs the one the `raven-xcode` action selects.

## The job passes

Three workflows keep one more kind of entry here, which Nx never reads: `job-pass-<job>-<hash>`,
written by a job as its last step once every step before it passed
(`.github/actions/remember-pass`). The hash is made by `tooling/ci/jobKeys.ts`, from the Nx hash
of every task the job runs (`tooling/ci/jobSuites.json` lists them per job) and from the CI
files, so it changes when anything the job's result depends on does. The entry holds the id of
the run that passed and the commit it named its artifacts for. A later run that makes the same
key finds the entry (`.github/actions/job-passes`) and does none of the job's work again:

- `e2e-tests.yml`, in its 🔎 Select job: an end to end job that already passed skips every
  step and ends green in seconds.
- `pull-request-checks.yml`, in its 🔑 Find the builds already made job (`keys`): a native job, or a part on a Mac, that already built downloads the
  earlier run's artifacts and uploads them under the new commit's name, so main's flows find
  them as they find any build, and builds nothing. A run started again finds its own entry,
  which the downloads skip, and builds in full: starting every job again drops the artifacts
  its attempt before uploaded, so there is no earlier build to publish.

- `smoke-test.yml`, on a pull request: each production image keeps an entry of its own,
  `smoke-pass-<product>-<hash>`, whose hash the job makes itself from git's ids for the
  Dockerfile, the files its `Dockerfile.dockerignore` allows into the context, the version file
  its check reads and the workflow, since the image is built by Docker, not Nx. An image that
  already passed on the same files is neither built nor started. main's run releases the image,
  so it builds every time and remembers nothing.

An entry is pruned two weeks after it was written like any other, so a job does its work in
full at least that often, and an artifact outlives its entry.

## Set it up on Balerion

Balerion runs UGOS (Debian 12) with Docker 29 at `/usr/bin/docker`. The `docker` share is
`/volume1/docker`, and `crivas` needs `sudo` for Docker (`nas setpw balerion` once, then
`nas sudo balerion '<command>'`, from the `synology-nas-ssh` skill).

1. **Porkbun.** In porkbun.com, Account, API Access, make an API key, and turn on API access for
   `maester.tv` (its Details page, API Access). Add a DNS record: `CNAME`, host `nx`, answer
   `raven-meleys.synology.me`, which follows the home IP through Synology's DDNS.
2. **Router.** Forward TCP `8445` to `192.168.50.234:8445`. Nothing else: the certificate is
   proved over DNS, so ports 80 and 443 stay closed.
3. **Files.** From the repo root:

   ```bash
   ssh balerion 'mkdir -p /volume1/docker/nx-cache/cache /volume1/docker/nx-cache/caddy'
   for f in Dockerfile Caddyfile docker-compose.yml; do
     ssh balerion "cat > /volume1/docker/nx-cache/$f" < "scripts/nx-cache/$f"
   done
   ssh balerion 'cat > /volume1/docker/nx-cache/.env && chmod 600 /volume1/docker/nx-cache/.env' < my-filled-in.env
   ```

   The `.env` is `.env.example` with a token from `openssl rand -hex 32` and Porkbun's two keys.
   Fill it in outside the repo and delete the local copy afterwards.

4. **Start it.** `nas sudo balerion 'cd /volume1/docker/nx-cache && docker compose up -d --build'`.
   The first start builds Caddy (a few minutes) and asks Let's Encrypt for the certificate;
   `nas sudo balerion 'docker logs nx-cache'` shows `certificate obtained successfully`.
5. **GitHub.** In the repository's Settings, Secrets and variables, Actions: the secret
   `NX_CACHE_TOKEN` (the token from the `.env`) and the variable `NX_CACHE_URL`
   (`https://nx.maester.tv:8445`, no trailing slash).

## Check it

From anywhere outside the LAN (a phone's hotspot, or a CI run):

```bash
curl -s -o /dev/null -w '%{http_code}\n' -H "Authorization: Bearer $TOKEN" https://nx.maester.tv:8445/v1/cache/probe
```

`404` means it works (the probe entry does not exist); `401` means the token differs from the
`.env`; `000` means nothing answered, so check the router forward and `docker ps` on Balerion.
In CI, the `🗄️ Nx remote cache` step of any job says which of these it met.

## Change it

- **Rotate the token:** a new value in Balerion's `.env` and in the `NX_CACHE_TOKEN` secret, then
  `docker compose up -d` there. Runs in between warn and go uncached.
- **Change the Caddyfile or Dockerfile:** copy the file over as in step 3, then
  `docker compose up -d --build`.
- **Empty the cache:** `nas sudo balerion 'find /volume1/docker/nx-cache/cache -type f -delete'`.
- **Size:** `ssh balerion 'du -sh /volume1/docker/nx-cache/cache'`. Two weeks of entries is the
  ceiling; shorten the prune container's `-mtime +14` if it grows too large.
