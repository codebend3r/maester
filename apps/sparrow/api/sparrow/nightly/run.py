"""Runs the nightly job over every Sonarr, Radarr and Lidarr the environment names, then Raven.

Instances are read as Sparrow reads them (`sparrow.registry.instances_from_env`):
`SONARR_VERMITHOR_URL` and `_API_KEY`, plus an optional `_REQUESTS`, the Seerr
staging root as that instance sees it. Raven is `RAVEN_URL` and
`RAVEN_SCAN_API_KEY`. It exits 1 when something needs a person.
"""

from __future__ import annotations

import argparse
import asyncio
import os
from collections.abc import Mapping
from dataclasses import dataclass

from sparrow.clients import ARR_CLIENTS
from sparrow.clients.arr import ArrClient
from sparrow.clients.arr_records import ARR_SERVICES
from sparrow.nightly.classify import Item
from sparrow.nightly.claude import DEFAULT_MODEL, AskClaude, make_ask
from sparrow.nightly.collections import repair_reported_collections
from sparrow.nightly.organize import Decide, make_decide, organize_requests
from sparrow.nightly.paths import repair_invalid_paths
from sparrow.nightly.raven import rescan_libraries
from sparrow.nightly.report import InstanceReport, needs_attention, write_summary
from sparrow.nightly.untrack import untrack_downloaded
from sparrow.registry import instances_from_env

# How often an arr is asked again while its database is locked, how often when a read gets no
# answer, and how long one answer may take.
LOCKED_RETRIES = 6
DROPPED_RETRIES = 2
REQUEST_TIMEOUT = 120.0
MISSING_ROOT = "Missing root folder: "
MODEL_VAR = "ARR_MODEL"
KEY_VAR = "ANTHROPIC_API_KEY"
SUMMARY_VAR = "GITHUB_STEP_SUMMARY"


@dataclass(frozen=True)
class Nightly:
    """One arr the job keeps, and the Seerr staging folder it files requests from."""

    arr: ArrClient
    requests_root: str | None

    @property
    def label(self) -> str:
        # The host as its environment variables spell it, as the TypeScript job labelled it.
        return f"{self.arr.service} {self.arr.host.upper()}"


def nightlies(env: Mapping[str, str]) -> list[Nightly]:
    """Every Sonarr, Radarr and Lidarr with a URL and a key."""
    return [
        Nightly(
            ARR_CLIENTS[i.service](
                i.host,
                i.url,
                i.api_key,
                locked_retries=LOCKED_RETRIES,
                dropped_retries=DROPPED_RETRIES,
                timeout=REQUEST_TIMEOUT,
            ),
            env.get(f"{i.service.upper()}_{i.host.upper()}_REQUESTS") or None,
        )
        for i in instances_from_env(env)
        if i.service in ARR_SERVICES and i.api_key
    ]


async def run(nightly: Nightly, decide: Decide, *, dry_run: bool) -> InstanceReport:
    arr = nightly.arr
    report = InstanceReport(nightly.label)
    try:
        errors = [h for h in await arr.health() if h.type == "error"]
        missing_roots = [
            (h.message or "").removeprefix(MISSING_ROOT)
            for h in errors
            if h.source == "RootFolderCheck" and (h.message or "").startswith(MISSING_ROOT)
        ]
        items = [Item.of(t) for t in await arr.titles()]
        report.invalid_paths = await repair_invalid_paths(
            arr, items, missing_roots, dry_run=dry_run
        )
        collections, errors = await repair_reported_collections(arr, items, errors, dry_run=dry_run)
        report.invalid_paths += collections
        organized = await organize_requests(
            arr, items, nightly.requests_root, decide, dry_run=dry_run
        )
        untracked = await untrack_downloaded(arr, items, dry_run=dry_run)
    except Exception as exc:  # one instance failing is reported; the others still run
        report.failure = str(exc)
        return report
    report.untracked, report.skipped = untracked.count, untracked.skipped
    report.health_errors = [h.message or "" for h in errors]
    report.moved, report.held = organized.moved, organized.held
    return report


async def run_all(env: Mapping[str, str], *, dry_run: bool) -> int:
    key = env.get(KEY_VAR)
    ask: AskClaude | None = make_ask(key, env.get(MODEL_VAR) or DEFAULT_MODEL) if key else None
    arrs = nightlies(env)
    if not arrs:
        raise SystemExit("No SONARR_*, RADARR_* or LIDARR_* instance is set")
    decide = make_decide(ask)
    # One at a time, in order: the arrs answer `database is locked` when hit in parallel.
    reports = [await run(n, decide, dry_run=dry_run) for n in arrs]
    await asyncio.gather(*(n.arr.aclose() for n in arrs))
    # Last, so Raven reads the files where the arrs' night left them.
    rescan = await rescan_libraries(env, dry_run=dry_run)
    summary = await write_summary(
        reports, rescan, dry_run=dry_run, ask=ask, summary_file=env.get(SUMMARY_VAR)
    )
    print(summary)
    return 1 if needs_attention(reports, rescan) else 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="python -m sparrow.nightly",
        description="Keep Sonarr, Radarr and Lidarr in a good state, and rescan Raven.",
    )
    parser.add_argument("--dry-run", action="store_true", help="report, and change nothing")
    args = parser.parse_args(argv)
    return asyncio.run(run_all(os.environ, dry_run=args.dry_run))
