---
name: run-branch-e2e
description: >-
  Use when the 🎬 E2E Tests workflow (`.github/workflows/e2e-tests.yml`) should run on GitHub for a branch before it merges, instead of only after a push to main: "run the e2e workflow on this branch", "run the e2e tests from this branch", "test this PR end to end on CI", "make sure every e2e passes before I merge", "dispatch e2e-tests.yml for <branch>". Targets any branch with an open pull request. Covers the temporary manual trigger the branch needs and its removal afterwards, waiting for the pull request checks to build the apps, starting the run, reporting each job as it lands, the known flakes, and fixing failures until every job passes.
---

# Run the E2E workflow on a branch

`e2e-tests.yml` runs on a push to main and nowhere else. Its device, desktop and Wren suites build nothing: they download the apps a pull request's checks run (`pull-request-checks.yml`) built for its head commit. To test a branch end to end before it merges, the branch gets a **temporary** manual trigger, its own pull request checks build the apps, and a manual run reads those builds. Once every job passes, the trigger comes out again, so main keeps running the workflow only on merges.

Invoking this skill is permission to add and later drop the temporary commit, to force-push the branch, and to start the workflow by hand. It is never permission to touch main.

## 1. Preflight

```bash
branch="$(git branch --show-current)"
git fetch origin
git status --short
gh pr view "$branch" --json number,url,headRefOid
git rev-parse HEAD "origin/$branch"
```

Stop and say why when the branch is empty or `main`, the tree is dirty, or the branch has no open pull request (the manual run finds builds only through one). Push first when the local tip is ahead of `origin/$branch`. Re-check `git branch --show-current` before every commit and push.

## 2. The temporary manual trigger

The branch can run the workflow by hand when both of these hold:

```bash
grep -n '^  workflow_dispatch:' .github/workflows/e2e-tests.yml
grep -n 'workflow_dispatch)' scripts/find_pr_builds.sh
```

When either is missing, add it as one commit of its own on top of the branch, `MAE: temporary: run the E2E workflow by hand on this branch`, so it drops cleanly at the end:

- `.github/workflows/e2e-tests.yml`: `workflow_dispatch:` under `on:`, beside `push`
- `scripts/find_pr_builds.sh`: replace the `[ "$EVENT" = push ] || nothing ...` guard and the merged pull request lookup with a `case "$EVENT"`:
  - `push)`: the merged pull request lookup as it was (`number`, `head` from `commits/$SHA/pulls`)
  - `workflow_dispatch)`: `number` from the open pull request that names `$SHA` (`map(select(.state == "open")) | .[0].number // empty`), `nothing` when there is none, and `head="$SHA"`
  - `*)`: `nothing "Not a push to main or a manual run"`
- `scripts/tests/test_native_ci.py`: the workflow's `on` now equals `{"push": {"branches": ["main"]}, "workflow_dispatch": ""}`

The selection (`scripts/select_native_checks.py`) already plans every group on a manual run, so every suite runs, not only the ones the branch affects. Run `bunx nx run-many -t test lint:py format:check -p scripts` before pushing; the pre-push hook runs the rest. Never skip the hooks.

## 3. Wait for the pull request checks

The manual run reads the builds of the commit it runs, so the pull request checks of that exact commit must pass first. Dispatching earlier fails every native suite on "no build".

```bash
sha="$(git rev-parse HEAD)"
bash ~/.claude/skills/fix-ci-until-green/scripts/watch-ci.sh "$sha"   # run_in_background
gh pr checks "$branch"
```

A red check is fixed first, by the `fix-ci-until-green` skill's rules, with the fix going into the branch's own commit (section 6), never into the temporary one.

## 4. Start the run and check what it found

```bash
gh workflow run e2e-tests.yml --ref "$branch"
gh run list --workflow e2e-tests.yml --branch "$branch" --event workflow_dispatch --limit 1 \
  --json databaseId,headSha,url
```

Confirm `headSha` is `$sha`. Once `🔎 Select affected E2E tests` finishes, its log must say the run is a full one and name this pull request's builds:

```bash
gh api --allow-escape-sequences "repos/codebend3r/maester/actions/jobs/<select job id>/logs" \
  | grep -aE 'Native check base|Pull request #'
# Native check base: full run (manual or no successful ancestor)
# Pull request #515 built <sha> in run <run id>:
```

A notice that nothing was found means the checks run for `$sha` has not passed or its artifacts expired; go back to step 3.

## 5. Report each job as it lands

Watch with a `Monitor` that prints each job once it starts or finishes, and exits with the run:

```bash
prev=""
while true; do
  s=$(gh run view <run id> --json status,jobs) || { sleep 30; continue; }
  cur=$(jq -r '.jobs[] | select(.status=="completed" or .status=="in_progress")
    | "\(.name): \(if .status=="completed" then .conclusion else "started" end)"' <<<"$s" | sort)
  comm -13 <(echo "$prev") <(echo "$cur"); prev=$cur
  [ "$(jq -r .status <<<"$s")" = completed ] && { echo "RUN DONE: $(gh run view <run id> --json conclusion --jq .conclusion)"; break; }
  sleep 30
done
```

Tell the user about every event as it arrives, with a table of passed, running, queued and failed jobs every few events. The longest suites (iPhone and iPad) take about 25 minutes.

## 6. A failed job

Read the failure before calling it anything:

```bash
gh api --allow-escape-sequences "repos/codebend3r/maester/actions/jobs/<job id>/logs" | sed 's/\x1b\[[0-9;]*m//g' > "<scratch>/job.log"
gh api "repos/codebend3r/maester/actions/runs/<run id>/artifacts" --jq '.artifacts[].name'
gh run download <run id> -n <artifact> -D "<scratch>/<artifact>"
```

Maestro's artifacts hold a screenshot and the view hierarchy of each failed step: look at them.

| What it shows                                                                       | What it is      | Do                                                   |
| ----------------------------------------------------------------------------------- | --------------- | ---------------------------------------------------- |
| Android's "System UI isn't responding" (or any system dialog) over the app          | Emulator hang   | Rerun the job once: `gh run rerun <run id> --failed` |
| `smoke:packaged` quit timeout, or a dpad flow that pressed Down before focus landed | Known CI flakes | Rerun once                                           |
| A test or flow failing on what the branch changed                                   | Real            | Fix it                                               |
| The same job failing the same way after a rerun                                     | Real            | Fix it                                               |

A fix goes into the branch's own commit, under the temporary one: commit it with `git commit --fixup=<the branch's commit>`, then `GIT_SEQUENCE_EDITOR=true git rebase -i --autosquash origin/main`, which keeps the temporary commit on top. Run the failing suite's local twin (the `run-all-e2e` skill lists each), the affected projects' checks and `bun run affected`, push with `git push --force-with-lease origin "HEAD:refs/heads/$branch"`, then go back to step 3: a new head needs its own pull request builds and a new run.

## 7. All green: take the trigger out

When `RUN DONE: success`, drop the temporary commit and push:

```bash
git rebase --onto "<temporary commit>^" "<temporary commit>"
git push --force-with-lease origin "HEAD:refs/heads/$branch"
```

When the trigger was put in the branch's own commit instead (no separate temporary commit), undo the three edits of section 2 by hand and amend. Either way, check `grep workflow_dispatch .github/workflows/e2e-tests.yml` prints nothing, update the pull request body if it mentions the manual run (the `pr-format` skill), and watch the new head's pull request checks to green.

## Never

- Dispatch before the pull request checks of that exact commit pass.
- Leave the manual trigger on the branch after the run passes, or merge it into main.
- Put a fix into the temporary commit, or skip a hook to push.
- Rerun a real failure until it passes: one rerun for a flake, and a repeat is real.

## Report

The run's URL, each job's result as it came, the flakes rerun, each real failure with its cause and fix, the final run that passed, and the commit the branch ended on with the trigger gone.
