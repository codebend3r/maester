---
name: board-sync
description: Use when the feature projects on GitHub may not match the pull requests. Triggers include "sync the board", "update the project", "put this PR on its feature's project", "move merged PRs to Done", "what's in progress", "add a feature project", "backfill the feature projects", or when a project item looks stale (merged PR still In Progress, PR missing from its feature's project).
---

# Board sync

Work is tracked as one GitHub Project per feature. The old "maester roadmap" board, its catalog and its sync scripts are gone; git history holds them.

## Feature projects

Each feature has its own project, and its pull requests are its stories: In Progress while open, Done once merged. `scripts/features.py` maps a PR's head branch to its feature, a `Feature: <name>` line in the PR body overrides that, and a PR matching neither becomes a feature of its own named after its title. Work with no PR yet goes in a feature's `stories` as a draft item.

- The `🗂️ Feature projects` workflow runs `scripts/sync_features.py --pr <n>` on every PR event, with the `PROJECTS_TOKEN` secret (a token with the `project` scope)
- To backfill or repair: `python3 scripts/sync_features.py` (open PRs and those merged in the last 5 days; `--days N`, `--dry-run`). It is idempotent
- A new feature: add it to `FEATURES` with its branch prefixes before opening its first PR, or put the `Feature:` line in the PR body

## Run it

1. Needs the `project` scope. On `missing required scopes [project]`, ask the user to run `! gh auth refresh -s project`
2. Preview: `python3 scripts/sync_features.py --dry-run`
3. Apply: `python3 scripts/sync_features.py`, with `--days N` to reach further back
4. A rate limit warning means GitHub's API budget is spent; every step is idempotent, so run it again later

To answer "what's in progress", sync first so stale statuses aren't reported as fact, then read the feature's project with `gh project item-list <number> --owner codebend3r --format json --limit 200`.

## Reporting back

In chat only, the lines the script prints for what changed, then its final line.
