# Claude context for arr nightly

The nightly job that keeps Sonarr, Radarr and Lidarr in a good state. It runs from `.github/workflows/arr-nightly.yml` on the self-hosted runner labelled `arr`, since the arrs are on the home network. `README.md` here says what it does.

- It reads instances from the environment as `SONARR_VERMITHOR_URL`, `_API_KEY` and an optional `_REQUESTS` (the Seerr staging root as the instance sees it), the pairs Sparrow's `.env` and `~/.config/media-organizer/arr.env` already hold.
- Everything goes through the arrs' own APIs, never a mount: a move is `PUT /series/{id}?moveFiles=true` (or `/movie`), so the arr moves the files and keeps its path right. A repair of a path that points at a missing folder is `moveFiles=false`.
- The library roots and the classification rules are `src/classify.ts`, the same rules as the `sonarr-requests-to-library` and `radarr-requests-to-library` skills. Change one, change the other.
- A title that fits several kinds is the only thing it asks Claude (`ANTHROPIC_API_KEY`, `ARR_MODEL`); the answer is checked against the options, so a wrong answer falls back to the rules. The report is also written by Claude, with a plain one when there is no key.
- `bun start:dry` changes nothing. Run it from this folder with the instances in the environment. Bun on a Mac may be refused the home network (Local Network privacy); the runner is not a Mac.
- Unmonitoring is one way by design: downloaded titles stay unmonitored, missing ones stay monitored. Never re-monitor a title with a file.
- It exits 1 when something needs a person: a failed instance, a held move, or a path no folder can fix. Health errors and skipped titles are reported but do not fail the run.
