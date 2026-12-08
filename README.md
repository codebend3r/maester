# maester

maester is a self-hosted media suite: a library and player, and an AI assistant for the friends who share the server. This repo is its workspace, an [Nx](https://nx.dev) 24 monorepo over [Bun](https://bun.sh) workspaces.

| App     | What it is                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------ |
| raven   | A self-hosted media library and direct-play player                                               |
| sparrow | The AI assistant: requests, playback fixes and lag answers, in its own chat app and inside raven |
| Wren    | raven's music app: on the web, the Mac, phones, tablets and TVs                                  |

| Project           | Path                  | What                                                                     |
| ----------------- | --------------------- | ------------------------------------------------------------------------ |
| `@sparrow/api`    | `apps/sparrow/api`    | sparrow's agent, tools, chat and FastAPI app; Python 3.12 run through uv |
| `@raven/supabase` | `apps/raven/supabase` | raven's Supabase Auth configuration and membership approval database     |
| `@raven/server`   | `apps/raven/server`   | raven's media server: NestJS on Fastify, SQLite index, ffmpeg            |
| `@raven/web`      | `apps/raven/web`      | raven's library and player: React 19 on Vite                             |
| `@raven/core`     | `libs/raven/core`     | raven's platform-agnostic core: API types, client, direct-play check     |
| `@shared/server`  | `libs/shared/server`  | Node server scaffolding: web app serving, SQLite migrations, env         |
| `scripts`         | `scripts`             | Repo tooling: tracker and board sync, NAS deploy, version bump           |

These are the core projects; [`CLAUDE.md`](CLAUDE.md#structure) lists every one, the device, desktop and Wren apps included.

Each app has a README of its own: [sparrow](apps/sparrow/README.md), [raven](apps/raven/README.md).

## Develop

You need Bun at the version `package.json` pins in `packageManager`, [uv](https://docs.astral.sh/uv/) for the Python projects, and `ffmpeg` and `ffprobe` on the PATH for raven's server and core tests.

The Python projects need Python 3.12. Run `uv python install 3.12` once, even when another Python is on the PATH: uv accepts only 3.12, and it stops at a broken interpreter it finds first, such as a leftover Intel Homebrew `python3` on Apple silicon. If `bun run verify` fails on a fresh clone, the `get-started` skill (`.claude/skills/get-started`) maps each common error to its fix.

```bash
bun install        # Nx, oxlint, oxfmt, and the git hooks
bun run verify     # spellcheck, lint, format check, typecheck, tests and build for every project
bun run affected   # the same for the projects changed since main; spellcheck still covers the whole repo
```

[Commands](docs/commands.md) lists every root `package.json` script with what it does; `bun run help` prints the same list.

Every pull request installs the dependencies once per runner OS, runs every check on every project at once in the standard checks matrix, then builds every native app, and health checks both production images beside them (`.github/workflows/pull-request-checks.yml`).

![The pull request checks: one install per runner OS, the standard checks matrix, then the native builds, all gated by Checks](docs/images/pr-checks-workflow.png)

The `ci:*` commands run those jobs on this machine, so a failing check reproduces without a push; [Pull request checks, locally](docs/ci-commands.md) lists them. [CI jobs](docs/ci-jobs.md) lists how long each job runs and what Nx restores from its cache. [raven's end to end coverage](apps/raven/docs/e2e-coverage.md) shows which features each raven app's end to end suite tests, and the gaps, and [Wren's end to end coverage](apps/wren/docs/e2e-coverage.md) does the same for Wren's.

The git hooks are lefthook's (`lefthook.yml`):

| Hook         | What it runs                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pre-commit` | lint-staged (`lint-staged.config.ts`): oxlint, oxfmt, gale and ruff fix the staged files                                                                                                   |
| `pre-push`   | The checks `bun run verify` runs but `dead-code`, `dead-css`, Lighthouse and axe-core, which the PR checks run, as one Nx run (`verify:push`), beside the CLAUDE.md audit (`claude-audit`) |

Start a product with `bun run dev:sparrow` or `bun run dev:raven`, then open it here:

| Project         | Started by            | URL                                | What's there                                                  |
| --------------- | --------------------- | ---------------------------------- | ------------------------------------------------------------- |
| `@raven/web`    | `bun run dev:raven`   | <http://localhost:5175>            | The library and player, hot reloaded; proxies `/api` to :8484 |
| `@raven/server` | `bun run dev:raven`   | <http://localhost:8484/api/health> | The API only; in dev it serves no pages                       |
| `@sparrow/api`  | `bun run dev:sparrow` | <http://localhost:8020/health>     | The health check; otherwise it serves only the Seerr webhook  |

raven's Vite holds 5175 strictly, off Vite's default 5173, and fails to start when another process has it. `WEB_PORT` in `apps/sparrow/.env` moves sparrow's.

Run one target through Nx: `bunx nx run @sparrow/api:test`, `bunx nx run @raven/server:test`, `bunx nx show project @raven/web`, `bun run graph`.

## Layout

```
apps/<product>/            one folder per product: its Dockerfile, compose, .env.example, VERSION, docs
apps/<product>/<project>/  its Nx projects, e.g. apps/sparrow/api
libs/<product>/<lib>/      libraries a product shares between its projects
libs/shared/<lib>/         libraries more than one product uses
scripts/                   repo tooling
docs/                      the command lists, the CI job timings and every product's design specs
```

The root holds only what the workspace needs. Projects have no `project.json`: Nx infers targets from each `package.json`'s scripts, limited to its `nx.includedScripts`. A Python project's scripts call uv.

Keep `.env` files in their product's folder. Nx loads a `.env` at the repo root into every task it runs.

## Tracker

Work is tracked in [GitHub Issues](https://github.com/codebend3r/maester/issues), rendered from [`scripts/catalog.py`](scripts/catalog.py), and on one GitHub Project per feature: the `🗂️ Feature projects` workflow (`.github/workflows/feature-projects.yml`) runs [`scripts/sync_features.py`](scripts/sync_features.py) on every pull request, putting it on its feature's project, which [`scripts/features.py`](scripts/features.py) names. The `board-sync` skill covers both.

## Releases

Every app, lib and API shares one semver version. `scripts/bump_version.sh <patch|minor|major>` sets it in every project's `package.json`, `VERSION` and `pyproject.toml` (and their lockfiles), commits `Release vX.Y.Z` and tags `vX.Y.Z`. Pushing the tag (`--push`) publishes its [GitHub release](https://github.com/codebend3r/maester/releases) through [`release.yml`](.github/workflows/release.yml), with notes listing the commits since the tag before it. After every merge into main, CI tags the merge `vX.Y.Z.N`, the Nth build of `X.Y.Z`, releases it on GitHub, and bakes it into raven's image, whose side menu shows it; the files stay at `X.Y.Z`, and the next bump drops the build number.
