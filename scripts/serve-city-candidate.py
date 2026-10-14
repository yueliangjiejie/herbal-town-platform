#!/usr/bin/env python3
"""Serve a private city candidate on loopback without copying it into public/ or dist/."""

import argparse
import http.server
import json
import shutil
import tempfile
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen


LIVE_NPC_ORIGIN = "https://healgardens.com"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("city", type=Path)
    parser.add_argument("--image", required=True, type=Path)
    parser.add_argument("--port", type=int, default=4184)
    parser.add_argument("--live-npc", action="store_true", help="Proxy only public NPC chat and approved-knowledge lookup to the live service")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    city = json.loads(args.city.read_text(encoding="utf-8"))
    if city.get("status") == "approved":
        raise SystemExit("This temporary preview is for private candidates, not production releases")
    if not city.get("walkable"):
        raise SystemExit("Preview requires the compiled city JSON with its collision grid")
    content_path = root / "docs/city-packs" / city["id"] / "scene-content.candidate.json"
    content = json.loads(content_path.read_text(encoding="utf-8")) if content_path.is_file() else None
    if content and (content.get("city_id") != city["id"] or content.get("status") != "pending_review"):
        raise SystemExit("Candidate content city/status mismatch")
    with tempfile.TemporaryDirectory(prefix="herbal-city-qa-") as directory:
        site = Path(directory)
        shutil.copytree(root / "ai-town/public/canvas-town", site / "canvas-town")
        (site / "assets").mkdir()
        shutil.copy2(root / "ai-town/public/assets/chinese-town-characters.png", site / "assets/chinese-town-characters.png")
        shutil.copy2(args.city, site / "canvas-town/cities" / f"{city['id']}.json")
        shutil.copy2(args.image, site / "canvas-town/cities" / f"{city['id']}.webp")
        scripts = []
        if content:
            shutil.copy2(content_path, site / "canvas-town/cities" / f"{city['id']}.preview-content.json")
            scripts.append(f'window.TOWN_CANDIDATE_PREVIEW_URL="./cities/{city["id"]}.preview-content.json";')
        if args.live_npc:
            scripts.append("window.TOWN_API_BASE=location.origin;window.TOWN_LIVE_NPC_PREVIEW=true;")
        if scripts:
            index = site / "canvas-town/index.html"
            index.write_text(index.read_text(encoding="utf-8").replace(
                "</head>", f"<script>{''.join(scripts)}</script>\n</head>", 1
            ), encoding="utf-8")
        shutil.copy2(root / "scripts/city-grid-preview.html", site / "qa-grid.html")
        engine = site / "canvas-town/js/engine.js"
        source = engine.read_text(encoding="utf-8")
        marker = "const publishedCities=new Set(['nanning']);"
        if source.count(marker) != 1:
            raise SystemExit("QA marker changed; do not silently bypass release gate")
        engine.write_text(source.replace(marker, f"const publishedCities=new Set(['nanning','{city['id']}']);"), encoding="utf-8")
        class CandidateHandler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *handler_args, **handler_kwargs):
                super().__init__(*handler_args, directory=directory, **handler_kwargs)

            def proxy_public_api(self, body=None):
                path = urlsplit(self.path)
                if not args.live_npc or path.path not in {"/api/town/npc-chat", "/api/town/knowledge-context"}:
                    self.send_error(404)
                    return
                if body is not None and path.path != "/api/town/npc-chat":
                    self.send_error(404)
                    return
                target = LIVE_NPC_ORIGIN + path.path + ("?" + path.query if path.query else "")
                request = Request(target, data=body, headers={"Content-Type": "application/json"} if body is not None else {},
                                  method="POST" if body is not None else "GET")
                try:
                    with urlopen(request, timeout=100) as response:
                        status, payload = response.status, response.read(65536)
                except HTTPError as error:
                    status, payload = error.code, error.read(65536)
                except URLError:
                    status, payload = 502, b'{"error":"npc service unavailable"}'
                self.send_response(status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)

            def do_GET(self):
                if urlsplit(self.path).path == "/api/town/knowledge-context":
                    self.proxy_public_api()
                else:
                    super().do_GET()

            def do_POST(self):
                if urlsplit(self.path).path != "/api/town/npc-chat":
                    self.send_error(404)
                    return
                length = int(self.headers.get("Content-Length", "0"))
                if length < 1 or length > 8192:
                    self.send_error(413)
                    return
                self.proxy_public_api(self.rfile.read(length))

        handler = CandidateHandler
        server = http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler)
        print(f"PRIVATE QA ONLY: http://127.0.0.1:{args.port}/canvas-town/?city={city['id']}", flush=True)
        print(f"GRID QA: http://127.0.0.1:{args.port}/qa-grid.html?city=/canvas-town/cities/{city['id']}.json&image=/canvas-town/cities/{city['id']}.webp", flush=True)
        if args.live_npc:
            print("NPC QA: messages and approved-knowledge queries go to healgardens.com; login and writes are not proxied", flush=True)
        try:
            server.serve_forever()
        finally:
            server.server_close()


if __name__ == "__main__":
    main()
