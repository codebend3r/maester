#!/usr/bin/env python3
"""Serves every live page at http://localhost:4488, and to the home network at this Mac's own
address, and does what their buttons ask. There is no password: any device on the home network can
use the buttons.

    serve.py          the server, which any live page starts by itself and which then stays
    serve.py ensure   starts it unless it runs already, and prints its address

/e2e/, /builds/ and /verify/ are the folders of the live pages' data; whatever updates a page
writes there.
"""

import ipaddress
import json
import os
import re
import sys
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from control import Controls
from folders import CHECKOUTS, DATA, HERE, start
from kinds import KINDS, Kind

PORT = int(os.environ.get("LIVE_PAGES_PORT", 4488))
URL = f"http://localhost:{PORT}"
PAGES = {"e2e": "End to end tests", "builds": "App builds", "verify": "Verify"}
FILES = re.compile(r"/(e2e|builds|verify)/(index\.html|data\.js|history/[\w.-]+\.js)?")
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8"}
NAME = "maester-live-pages"
# Read as this starts: the server outlives the worktree that started it.
FRONT = (HERE / "front.html").read_text()


def answers() -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/hello", timeout=2) as said:
            return said.read().decode() == NAME
    except (OSError, ValueError):
        return False


def ensure() -> str | None:
    """The pages' address, once something answers there; None when the port is another program's."""
    if answers():
        return URL
    start(HERE / "serve.py", cwd=DATA, log=DATA / "serve.log")
    for _ in range(20):
        time.sleep(0.25)
        if answers():
            return URL
    print(
        f"Nothing of ours answers on port {PORT}, so the page opens as a file, without buttons.",
        flush=True,
    )
    return None


def home(kind: Kind) -> str | None:
    """A checkout to look the worktrees up from: the last run's, which may be gone since."""
    try:
        last = json.loads((kind.folder / "run.json").read_text())["where"]["root"]
    except (OSError, ValueError, KeyError):
        last = None
    known = [*([last] if last else []), *map(str, CHECKOUTS)]
    return next((root for root in known if (Path(root) / kind.needs).exists()), None)


def front() -> str:
    """The list of the pages that have been made."""
    links = "".join(
        f'<li><a href="/{name}/">{title}</a></li>'
        for name, title in PAGES.items()
        if (DATA / name / "index.html").exists()
    )
    return FRONT.replace("@@links@@", links)


def kind_of(path: str, last: str) -> Kind | None:
    """The kind of run whose own address this is."""
    return next((kind for kind in KINDS.values() if path == f"/{kind.name}/{last}"), None)


class Handler(BaseHTTPRequestHandler):
    def answer(self, status: int, body: bytes = b"", kind: str = "text/plain", **more: str) -> None:
        self.send_response(status)
        for name, value in {
            "Content-Type": kind,
            "Content-Length": str(len(body)),
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            **more,
        }.items():
            self.send_header(name, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def is_ours(self) -> bool:
        """Whether our own pages ask, from this Mac or the home network: any site open in a browser
        can reach us too."""
        if not ipaddress.ip_address(self.client_address[0]).is_private:
            return False
        if self.headers.get("Host") not in (
            f"localhost:{PORT}",
            f"127.0.0.1:{PORT}",
            f"{self.connection.getsockname()[0]}:{PORT}",
        ):
            return False
        return self.headers.get("Sec-Fetch-Site", "none") in ("none", "same-origin") or (
            self.command == "GET" and self.headers.get("Sec-Fetch-Mode") == "navigate"
        )

    def do_GET(self):
        path = self.path.split("?")[0]
        if not self.is_ours():
            return self.answer(403)
        if path == "/hello":
            return self.answer(200, NAME.encode())
        if path == "/":
            return self.answer(200, front().encode(), TYPES[".html"])
        if path.strip("/") in PAGES and not path.endswith("/"):
            return self.answer(302, Location=f"{path}/")
        kind = kind_of(path, "choices")
        if kind:
            held = json.dumps(Controls(kind).choices(home(kind)))
            return self.answer(200, held.encode(), "application/json")
        match = FILES.fullmatch(path)
        file = DATA / match[1] / (match[2] or "index.html") if match else None
        if not file or not file.is_file():
            return self.answer(404)
        self.answer(200, file.read_bytes(), TYPES[file.suffix])

    do_HEAD = do_GET

    def do_POST(self):
        size = int(self.headers.get("Content-Length") or 0)
        kind = kind_of(self.path, "do")
        # Another site can never send this header: its browser asks first, and gets no yes.
        if not kind or not self.is_ours() or self.headers.get("X-Live") != "1" or size > 20000:
            return self.answer(403)
        try:
            wrong = Controls(kind).act(json.loads(self.rfile.read(size)), home(kind))
        except Exception as problem:
            print(f"The page asked for something that failed: {problem!r}", flush=True)
            wrong = f"That did not work: {problem}"
        self.answer(200, json.dumps({"wrong": wrong}).encode(), "application/json")

    def log_message(self, *_):
        pass


def main() -> None:
    if sys.argv[1:] != ["ensure"]:
        ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
    address = ensure()
    if not address:
        sys.exit(1)
    print(address)


if __name__ == "__main__":
    main()
