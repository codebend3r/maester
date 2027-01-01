# Live pages

Pages that follow a long local run as it happens, drawn as devices instead of logs. They run on a Mac.

| Page                          | Follows          | Started by                                   |
| ----------------------------- | ---------------- | -------------------------------------------- |
| http://localhost:4488/e2e/    | `bun e2e`        | `e2e_queue.py`, in `/run-all-e2e`            |
| http://localhost:4488/builds/ | `/run-ci-builds` | `builds_queue.py`, which its `run.sh` starts |
| http://localhost:4488/verify/ | `bun verify`     | the `/maester-verify` skill's code           |

Each keeps a history of every run that is over. The first two also each keep a line of runs, shared by every worktree on this Mac.

http://localhost:4488 lists them. The first page to start also starts the server, which then stays. It answers the whole home network, with no password, and the pages' buttons start and stop runs.

## Files

What runs:

| File                              | Does                                                            |
| --------------------------------- | --------------------------------------------------------------- |
| `live.py`                         | Writes what a page shows every three seconds, and opens it      |
| `e2e_queue.py`, `builds_queue.py` | Wait in line, then run `bun e2e` or the builds                  |
| `serve.py`, `front.html`          | The server, and its list of the pages                           |
| `playwrightReporter.ts`           | Tells the page about each Playwright test as it starts and ends |

What both kinds of run share:

| File                           | Does                                                            |
| ------------------------------ | --------------------------------------------------------------- |
| `kinds.py`                     | How the two differ: their commands, folders and scripts         |
| `line.py`, `turn.py`           | The line of runs, and one process's wait in it                  |
| `following.py`                 | Follows the run going on, then each one behind it               |
| `control.py`, `stopping.py`    | What each button does, and how a run is ended                   |
| `history.py`                   | Keeps every run that is over                                    |
| `runs.py`, `logs.py`           | A run's folder, and what its logs say                           |
| `checkouts.py`, `processes.py` | The repo's checkouts and their suites, and this Mac's processes |

What is one page's own:

| File                                                        | Does                                                   |
| ----------------------------------------------------------- | ------------------------------------------------------ |
| `builds.py`, `github.py`                                    | The apps and their builds, and a pull request's checks |
| `e2e.py`                                                    | The suites                                             |
| `suite_tests.py`, `playwright_tests.py`, `maestro_tests.py` | A suite's single tests, from its runner's own files    |

`folders.py` says where the data is. The page is `web/`, which `page.py` bundles into one file with the repo's fonts and icons inside. `page.ts` is its entry, and `bunx nx run scripts:typecheck` checks its types. `bunx nx run scripts:axe` holds the pages, and the verify page with them, to WCAG 2.2 A and AA, over made-up runs with every state in them.

## The data

The data is not in the repo. It is in `~/.claude/live-pages/` (`LIVE_PAGES_HOME` moves it), one folder for every worktree, since they share one line of runs and one history.

## Changing them

- An open page picks up a change to `web/` by itself while its run goes on.
- The server keeps the code it started with. After a change to `serve.py`, `control.py` or anything they use, stop it (`lsof -nP -iTCP:4488 -sTCP:LISTEN`); the next page starts it again.
- To try a change beside the real pages, set `LIVE_PAGES_HOME` to an empty folder and `LIVE_PAGES_PORT` to a free port.
