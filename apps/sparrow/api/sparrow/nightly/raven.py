"""The night's last step: every one of Raven's libraries is fully scanned.

Raven scans on its own server, one library after another, long past this job's
end, so all this step does is start it: `POST /api/scans/nightly`, opened by the
key Raven and this job share (`RAVEN_SCAN_API_KEY`). It runs after the arrs, so
the scans see the files where the night left them. A library that could not be
read says so on its own page in Raven.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass

from pydantic.dataclasses import dataclass as record

from sparrow.clients.base import ClientError, HttpClient
from sparrow.clients.wire import RECORD

URL_VAR = "RAVEN_URL"
KEY_VAR = "RAVEN_SCAN_API_KEY"
SCAN_PATH = "/api/scans/nightly"


@dataclass(frozen=True)
class RescanReport:
    """What came of asking Raven: the libraries it is scanning, or why it is not.
    Both are None on a dry run, which asks nothing."""

    libraries: int | None = None
    failure: str | None = None


@record(config=RECORD)
class Started:
    libraries: int


class RavenScans(HttpClient):
    """Raven as this job sees it: the one route the shared key opens."""

    service = "raven"

    def __init__(self, base_url: str, api_key: str):
        super().__init__(base_url, {"Authorization": f"Bearer {api_key}"})

    async def start(self) -> Started:
        answer = await self.post_json(SCAN_PATH)
        return self.parse(Started, answer, SCAN_PATH, method="POST")


async def rescan_libraries(env: Mapping[str, str], *, dry_run: bool) -> RescanReport:
    """Starts a full scan of every library. A setting that is missing, or a Raven that
    refuses or does not answer, is reported; the arrs' results still stand."""
    missing = [var for var in (URL_VAR, KEY_VAR) if not env.get(var, "").strip()]
    if missing:
        return RescanReport(failure=f"{' and '.join(missing)} not set")
    if dry_run:
        return RescanReport()
    raven = RavenScans(env[URL_VAR].strip(), env[KEY_VAR].strip())
    try:
        return RescanReport(libraries=(await raven.start()).libraries)
    except ClientError as exc:
        return RescanReport(failure=str(exc))
    finally:
        await raven.aclose()
