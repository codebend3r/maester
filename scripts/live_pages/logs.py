"""What a build's or a suite's log says: the step it is on, its newest lines, and what Nx reused."""

import re
from pathlib import Path
from typing import Any

ANSI = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")
CACHE = re.compile(r"^\s*Cache:\s+(?:(\d+)/(\d+) hit|Skipped)", re.M)
SECOND_TRY = ", try 2 ==="
# What a log's newest lines mean, first match wins on each line, newest line first.
STEPS = [
    (r"pod install|Installing \S+ \(|Generating Pods", "Installing native libraries"),
    (r"CodeSign|codesign", "Signing the app"),
    (r"^Ld |Linking", "Linking the app"),
    (r"CompileC|SwiftCompile|CompileSwift|:compile|buildCMake", "Compiling native code"),
    (r"^> Task :", "Building the Android app"),
    (r"modules transformed|vite v|rolldown", "Bundling the web app"),
    (r"Metro|Bundled \d|Writing bundle", "Bundling the app"),
    (r"prebuild", "Preparing the native project"),
    (r"Making|Packaging|\.dmg", "Packaging the app"),
    (r"[Dd]ownload|Fetching", "Downloading what it needs"),
]
# A log is read from its end: no step or failure is explained further back.
READ = 24576


def born(path: Path) -> float:
    """When a file was made, or last written where the system does not say, as on Linux."""
    stat = path.stat()
    return getattr(stat, "st_birthtime", stat.st_mtime)


def text_of(path: Path | None) -> str:
    """A whole log without its colors, or nothing when there is none yet."""
    return ANSI.sub("", path.read_text(errors="replace")) if path and path.exists() else ""


def lines_of(path: Path) -> list[str]:
    try:
        with path.open("rb") as file:
            file.seek(max(0, path.stat().st_size - READ))
            text = file.read().decode(errors="replace")
    except OSError:
        return []
    clean = (ANSI.sub("", line.split("\r")[-1]).strip() for line in text.splitlines())
    return [line for line in clean if re.search(r"\w", line)]


def step_in(line: str) -> str | None:
    if ninja := re.match(r"\[(\d+)/(\d+)\]", line):
        return f"Compiling file {ninja[1]} of {ninja[2]}"
    if heading := re.match(r"=== (?!\d+\.)(.+?) ===$", line):
        return heading[1]
    return next((words for pattern, words in STEPS if re.search(pattern, line)), None)


def step_of(path: Path) -> str:
    steps = (step_in(line) for line in reversed(lines_of(path)[-60:]))
    return next((step for step in steps if step), "")


def failure(path: Path) -> dict[str, Any]:
    """What the page shows of something that went wrong."""
    return {"lines": [line[:200] for line in lines_of(path)][-12:], "log": str(path)}


def total(counts: list[tuple[str, str]]) -> list[int] | None:
    """How many Nx tasks came from the cache, and of how many, over the commands that say so."""
    counted = [(int(hit), int(of)) for hit, of in counts if of]
    return [sum(part) for part in zip(*counted, strict=True)] if counted else None


def reused(path: Path) -> list[int] | None:
    return total(CACHE.findall(text_of(path)))


def nx_of(path: Path | None, *, is_over: bool) -> dict[str, Any]:
    """Whether a suite's tests were a hit, once it is over, and how much of the app build before
    them was. Nx sums up each command it ran, and the tests are the last one."""
    # Only the try that counts: a second one starts below its own heading.
    found = CACHE.findall(text_of(path).split(SECOND_TRY)[-1])
    before, tests = (found[:-1], found[-1]) if is_over and found else (found, ("", ""))
    hit, of = tests
    return {"result": ("hit" if hit == of else "miss") if of else None, "build": total(before)}
