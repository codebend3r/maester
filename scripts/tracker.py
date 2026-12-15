"""What `sync_features.py` and `features.py` share: the repo, `gh`, and a project item's Status."""

import json
import subprocess
from typing import Literal

OWNER = "codebend3r"
REPO = f"{OWNER}/maester"

# A project item's Status field and its options, as every feature project names them.
STATUS_FIELD = "Status"
Status = Literal["Todo", "In Progress", "Done"]
IN_PROGRESS: Status = "In Progress"
DONE: Status = "Done"


class RateLimited(RuntimeError):
    """GitHub's API budget, shared by everything signed in as this user, is used up."""


def gh(*args: str) -> str:
    r = subprocess.run(["gh", *args], capture_output=True, text=True)
    if r.returncode != 0:
        error = RateLimited if "rate limit" in r.stderr.lower() else RuntimeError
        raise error(f"gh {' '.join(args)}\n{r.stderr}")
    return r.stdout.strip()


def gh_json(*args: str):  # the JSON's shape is the caller's to name
    """`gh` with JSON output, parsed; None when it printed nothing."""
    out = gh(*args)
    return json.loads(out) if out else None
