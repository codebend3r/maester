# Arr nightly

Keeps Sonarr, Radarr and Lidarr in a good state, every night at about 3:43 a.m. Toronto time, and from the Actions tab (`🎞️ Arr nightly`, with a dry run option).

For each instance it:

1. **Repairs invalid paths.** A title whose path sits under a root the instance reports missing, or whose tracked files have no folder, is repointed (`moveFiles=false`) when exactly one folder of that name exists in another library folder, and rescanned. Anything it cannot fix is listed for a person.
2. **Untracks what is downloaded.** Movies, episodes and albums that have files are unmonitored so they are never grabbed again. What is missing stays monitored.
3. **Files Seerr's requests.** Titles still in the staging folder (`SONARR_VERMITHOR_REQUESTS`, `RADARR_VERMITHOR_REQUESTS`) move to the right library through the instance, by the rules in `src/classify.ts`. A title that fits several kinds is decided by Claude from the allowed options.

The job summary carries a report written by Claude (a plain one without a key). The run fails when a person is needed.

## Setup

- A self-hosted runner on the home network with the label `arr`.
- Repository secrets `ANTHROPIC_API_KEY` and `ARR_ENV`, the latter holding the lines of `~/.config/media-organizer/arr.env`.

## Run it by hand

```sh
cd apps/arr/nightly
set -a; . ~/.config/media-organizer/arr.env; set +a
bun start:dry
```
