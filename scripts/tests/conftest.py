import sys
from pathlib import Path

# The scripts import each other as top-level modules, as they do when run from `scripts/`, and the
# live pages' modules as they do from `scripts/live_pages/`.
SCRIPTS = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(SCRIPTS), str(SCRIPTS / "live_pages")]
