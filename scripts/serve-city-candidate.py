#!/usr/bin/env python3
"""Serve a private city candidate on loopback without copying it into public/ or dist/."""

import argparse
import http.server
import json
import shutil
import tempfile
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("city", type=Path)
    parser.add_argument("--image", required=True, type=Path)
    parser.add_argument("--port", type=int, default=4184)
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
        if content:
            shutil.copy2(content_path, site / "canvas-town/cities" / f"{city['id']}.preview-content.json")
            index = site / "canvas-town/index.html"
            index.write_text(index.read_text(encoding="utf-8").replace(
                "</head>", f'<script>window.TOWN_CANDIDATE_PREVIEW_URL="./cities/{city["id"]}.preview-content.json"</script>\n</head>', 1
            ), encoding="utf-8")
        shutil.copy2(root / "scripts/city-grid-preview.html", site / "qa-grid.html")
        engine = site / "canvas-town/js/engine.js"
        source = engine.read_text(encoding="utf-8")
        marker = "const publishedCities=new Set(['nanning']);"
        if source.count(marker) != 1:
            raise SystemExit("QA marker changed; do not silently bypass release gate")
        engine.write_text(source.replace(marker, f"const publishedCities=new Set(['nanning','{city['id']}']);"), encoding="utf-8")
        handler = lambda *a, **kw: http.server.SimpleHTTPRequestHandler(*a, directory=directory, **kw)
        server = http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler)
        print(f"PRIVATE QA ONLY: http://127.0.0.1:{args.port}/canvas-town/?city={city['id']}", flush=True)
        print(f"GRID QA: http://127.0.0.1:{args.port}/qa-grid.html?city=/canvas-town/cities/{city['id']}.json&image=/canvas-town/cities/{city['id']}.webp", flush=True)
        try:
            server.serve_forever()
        finally:
            server.server_close()


if __name__ == "__main__":
    main()
