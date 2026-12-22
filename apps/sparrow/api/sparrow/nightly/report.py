"""The night's report: written by Claude when a key is set, a plain one otherwise."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from pathlib import Path

from sparrow.nightly.claude import AskClaude
from sparrow.nightly.paths import InvalidPath
from sparrow.nightly.raven import RescanReport

SUMMARY_SYSTEM = (
    "You write the nightly report for a home media server (Sonarr, Radarr, Lidarr, and "
    "Raven, the player). Given each instance's results as JSON, and Raven's full rescan of its "
    "libraries, write short markdown: one line per instance of what changed and one for Raven, "
    'then a "Needs a human" list of anything unresolved (invalid paths with no fix, held moves, '
    "skipped titles, failures, health errors). Say plainly when everything is fine. No preamble."
)
SUMMARY_TOKENS = 1_000


@dataclass
class InstanceReport:
    label: str  # "sonarr VERMITHOR"
    untracked: int = 0
    health_errors: list[str] = field(default_factory=list)
    invalid_paths: list[InvalidPath] = field(default_factory=list)
    moved: list[str] = field(default_factory=list)
    held: list[str] = field(default_factory=list)
    skipped: list[str] = field(default_factory=list)
    failure: str | None = None


def needs_attention(reports: list[InstanceReport], rescan: RescanReport) -> bool:
    """A person is needed: a failed instance, a held move, a path no folder can fix, or a
    rescan Raven did not start.
    Health errors and skipped titles are reported but do not fail the run."""
    return bool(rescan.failure) or any(
        r.failure or r.held or any(p.unresolved for p in r.invalid_paths) for r in reports
    )


def _rescan_line(rescan: RescanReport) -> str:
    if rescan.failure:
        return f"- Rescan not started: {rescan.failure}"
    if rescan.libraries is None:
        return "- Would fully rescan every library"
    return f"- Started a full rescan of {rescan.libraries} libraries"


def plain_summary(reports: list[InstanceReport], rescan: RescanReport, *, dry_run: bool) -> str:
    lines = ["## Arr nightly (dry run)" if dry_run else "## Arr nightly"]
    for r in reports:
        lines.append(f"### {r.label}")
        if r.failure:
            lines.append(f"- Failed: {r.failure}")
        lines.append(f"- Unmonitored {r.untracked} downloaded titles")
        lines += [f"- Moved {entry}" for entry in r.moved]
        lines += [f"- Held {entry}" for entry in r.held]
        lines += [f"- Path {p.title} ({p.path}): {p.described()}" for p in r.invalid_paths]
        lines += [f"- Skipped {entry}" for entry in r.skipped]
        lines += [f"- Health: {entry}" for entry in r.health_errors]
    lines += ["### Raven", _rescan_line(rescan)]
    return "\n".join(lines)


async def write_summary(
    reports: list[InstanceReport],
    rescan: RescanReport,
    *,
    dry_run: bool,
    ask: AskClaude | None,
    summary_file: str | None,
) -> str:
    """Claude writes the report when a key is set; the plain one stands in when it is not,
    or when the call fails. It is added to the job summary when there is one."""
    written = ""
    if ask is not None:
        prompt = json.dumps(
            {
                "isDryRun": dry_run,
                "reports": [asdict(r) for r in reports],
                "ravenRescan": asdict(rescan),
            }
        )
        try:
            written = await ask(SUMMARY_SYSTEM, prompt, SUMMARY_TOKENS)
        except Exception:  # the plain report stands in
            written = ""
    summary = written or plain_summary(reports, rescan, dry_run=dry_run)
    if summary_file:
        with Path(summary_file).open("a", encoding="utf-8") as out:
            out.write(f"{summary}\n")
    return summary
