"""The page every live page is: web/ bundled into one file, its fonts and icons inside it, so that
it opens with no server too."""

import subprocess
import tempfile
from pathlib import Path

from folders import HERE

WEB = HERE / "web"


def sources() -> dict[Path, float]:
    """When each of the page's files last changed."""
    return {file: file.stat().st_mtime for file in sorted(WEB.glob("*"))}


def build() -> str:
    with tempfile.TemporaryDirectory() as folder:
        subprocess.run(
            [
                "bun",
                "build",
                "--compile",
                "--target=browser",
                str(WEB / "index.html"),
                f"--outdir={folder}",
            ],
            cwd=WEB,
            check=True,
            capture_output=True,
            text=True,
        )
        return (Path(folder) / "index.html").read_text()
