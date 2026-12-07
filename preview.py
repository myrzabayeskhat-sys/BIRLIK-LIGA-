#!/usr/bin/env python3
"""Local Golos preview for BIRLIK LIGA. Read-only.

Serves the site in ./site and answers the same public paths the page fetches:

  /data.json
  /engagement.json
  /api/players/schedule
  /api/players/transactions
  /api/players/public
  /api/players/market
  /api/players/avatar/<uuid>

Default (auto): proxy those GETs to https://astanabl.kz. If the live host
does not answer, fall back to ./fixtures (each file is marked _previewFixture).

  python3 preview.py
  python3 preview.py --fixtures
  python3 preview.py --live

No POST, PUT, PATCH, or DELETE is forwarded. Nothing is deployed.
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import re
import sys
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"
FIXTURES = ROOT / "fixtures"
LIVE = "https://astanabl.kz"
PORT = 8193

FIXTURE_OF = {
    "/data.json": "data.json",
    "/engagement.json": "engagement.json",
    "/api/players/schedule": "schedule.json",
    "/api/players/transactions": "transactions.json",
    "/api/players/public": "players.json",
    "/api/players/market": "market.json",
}
AVATAR = re.compile(r"^/api/players/avatar/([0-9a-f-]{36})$", re.I)


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def do_POST(self):
        self._reject_write()

    def do_PUT(self):
        self._reject_write()

    def do_PATCH(self):
        self._reject_write()

    def do_DELETE(self):
        self._reject_write()

    def _reject_write(self):
        body = b'{"error":"preview is read-only"}'
        self.send_response(405)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Allow", "GET, HEAD")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path in FIXTURE_OF or AVATAR.match(path):
            self._serve_data(path)
            return
        super().do_GET()

    def _serve_data(self, path):
        mode = self.server.mode  # type: ignore[attr-defined]
        if mode == "fixtures":
            if self._serve_fixture(path):
                return
            self.send_error(404, "fixture missing")
            return
        if mode == "live":
            try:
                self._proxy(path)
                return
            except Exception as exc:
                self.send_error(502, f"live GET failed: {exc}")
                return
        try:
            self._proxy(path)
        except Exception:
            if not self._serve_fixture(path):
                self.send_error(502, "live GET failed and no fixture")

    def _proxy(self, path):
        req = urllib.request.Request(
            LIVE + path,
            headers={"User-Agent": "ABL-Golos-Preview/1.0 (read-only GET)", "Accept": "*/*"},
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=20) as res:
            payload = res.read()
            ctype = res.headers.get("Content-Type", "application/octet-stream")
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-ABL-Data-Source", "live")
        self.end_headers()
        self.wfile.write(payload)

    def _serve_fixture(self, path):
        avatar = AVATAR.match(path)
        if avatar:
            folder = SITE / "assets" / "avatars"
            stem = avatar.group(1)
            for ext, ctype in ((".jpg", "image/jpeg"), (".png", "image/png"), ("", "application/octet-stream")):
                file = folder / f"{stem}{ext}"
                if file.is_file():
                    payload = file.read_bytes()
                    self.send_response(200)
                    self.send_header("Content-Type", ctype)
                    self.send_header("Content-Length", str(len(payload)))
                    self.send_header("Cache-Control", "no-store")
                    self.send_header("X-ABL-Data-Source", "fixture")
                    self.end_headers()
                    self.wfile.write(payload)
                    return True
            return False
        name = FIXTURE_OF.get(path)
        if not name:
            return False
        file = FIXTURES / name
        if not file.is_file():
            return False
        payload = file.read_bytes()
        # Ensure the marker survives even if a file was copied plain.
        try:
            data = json.loads(payload)
            if isinstance(data, dict) and "_previewFixture" not in data:
                data["_previewFixture"] = True
                payload = json.dumps(data, ensure_ascii=False).encode("utf-8")
        except json.JSONDecodeError:
            pass
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-ABL-Data-Source", "fixture")
        self.end_headers()
        self.wfile.write(payload)
        return True


def main():
    parser = argparse.ArgumentParser(description="BIRLIK LIGA Golos local preview (read-only)")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--fixtures", action="store_true", help="serve captured public responses only")
    group.add_argument("--live", action="store_true", help="proxy public GETs and do not fall back")
    parser.add_argument("--port", type=int, default=PORT)
    args = parser.parse_args()
    mode = "fixtures" if args.fixtures else "live" if args.live else "auto"
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    server.mode = mode
    print(f"Golos preview  http://127.0.0.1:{args.port}/  data={mode}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped", flush=True)


if __name__ == "__main__":
    main()
