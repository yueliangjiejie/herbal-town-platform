#!/usr/bin/env python3
"""Fail-closed, reusable geometry and release gate for a single Canvas city pack."""

import argparse
import hashlib
import json
import math
import struct
from collections import deque
from pathlib import Path

SHARED_NPC_CHARACTERS = {
    "李时珍": "f1", "老药工": "f4", "经方先生": "f7",
    "食养师": "f6", "药膳掌柜": "f3", "安全巡检官": "f2",
}


def image_size(image):
    data = image.read_bytes()
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return struct.unpack(">II", data[16:24])
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        if data[12:16] == b"VP8 ":
            return struct.unpack("<HH", data[26:30])
        if data[12:16] == b"VP8X":
            return int.from_bytes(data[24:27], "little") + 1, int.from_bytes(data[27:30], "little") + 1
    raise ValueError("unsupported PNG/WebP format")


def check_pack(city, image, sources=None, release=False):
    errors = []
    width, height = image_size(image)
    grid = city.get("walkable") or []
    tile = city.get("tileDim", 0)
    digest = hashlib.sha256(image.read_bytes()).hexdigest()
    if (width, height) != (city["world"]["w"], city["world"]["h"]):
        errors.append("map dimensions differ from city world")
    if city.get("map_sha256") != digest:
        errors.append("map hash differs from collision pack")
    if not isinstance(tile, int) or tile < 8 or not grid or any(
        len(row) != math.ceil(width / tile) or any(cell not in (0, 1) for cell in row) for row in grid
    ) or len(grid) != math.ceil(height / tile):
        errors.append("collision grid dimensions/cells invalid")
        return errors
    rows, cols = len(grid), len(grid[0])

    def point(name, x, y):
        cell = (int(x // tile), int(y // tile))
        if not (0 <= x < width and 0 <= y < height and 0 <= cell[0] < cols and 0 <= cell[1] < rows):
            errors.append(f"{name}: outside image/grid")
            return None
        if grid[cell[1]][cell[0]] != 1:
            errors.append(f"{name}: blocked tile {cell}")
            return None
        return cell

    start = point("player spawn", city["player"]["startX"], city["player"]["startY"])
    seen = set()
    if start:
        seen.add(start)
        queue = deque([start])
        while queue:
            x, y = queue.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < cols and 0 <= ny < rows and grid[ny][nx] == 1 and (nx, ny) not in seen:
                    seen.add((nx, ny))
                    queue.append((nx, ny))
    for npc in city.get("npcSpawns", []):
        cell = point(f"NPC {npc['name']}", npc["pixelX"], npc["pixelY"])
        if cell and cell not in seen:
            errors.append(f"NPC {npc['name']}: unreachable")
    if len(city.get("npcSpawns", [])) != 6 or {
        npc.get("name"): npc.get("character") for npc in city.get("npcSpawns", [])
    } != SHARED_NPC_CHARACTERS:
        errors.append("city must reuse the 6 shared NPC names and sprite characters")
    scenes = []
    for zone_id, zone in city.get("zones", {}).items():
        cell = point(f"zone {zone_id}", zone["x"], zone["y"])
        if cell and cell not in seen:
            errors.append(f"zone {zone_id}: unreachable")
        for scene in zone.get("scenes", []):
            scenes.append(scene)
            cell = point(f"scene {scene['id']}", scene["x"], scene["y"])
            if cell and cell not in seen:
                errors.append(f"scene {scene['id']}: unreachable")
    if not 8 <= len(scenes) <= 16 or len({scene.get("id") for scene in scenes}) != len(scenes):
        errors.append("requires 8-16 unique collection scenes")
    walkable_count = sum(map(sum, grid))
    if not 0 < walkable_count < rows * cols * 0.45:
        errors.append("grid appears empty or over-broad")
    if release:
        if city.get("status") != "approved":
            errors.append("release requires city status=approved")
        if any(
            scene.get("status") != "approved" or not scene.get("source_ids")
            or not scene.get("content_id") or not scene.get("content_version")
            or not scene.get("reviewed_by") or not scene.get("reviewed_at")
            for scene in scenes
        ):
            errors.append("release requires reviewed, sourced, versioned content for every scene")
        if not sources or sources.get("city_id") != city["id"]:
            errors.append("release requires matching source registry")
        else:
            registry = {item["source_id"]: item for item in sources.get("sources", [])}
            for source_id in {ref for scene in scenes for ref in scene.get("source_ids", [])}:
                item = registry.get(source_id)
                rights_ok = item and (item.get("rights_status") == "approved_for_public_claims" or (
                    item.get("source_type") == "generated_visual"
                    and item.get("rights_status") == "owner_approved_for_web_game_screenshots_and_share_images"
                ))
                if not item or item.get("status") != "verified" or not (
                    item.get("sha256") or item.get("snapshot_sha256")
                ) or not rights_ok:
                    errors.append(f"source {source_id}: not verified for public claims")
                    continue
                source_file = item.get("original_path") or item.get("snapshot_path")
                source_hash = item.get("sha256") or item.get("snapshot_sha256")
                if not source_file or not (Path(__file__).resolve().parents[1] / source_file).is_file():
                    errors.append(f"source {source_id}: immutable original/snapshot missing")
                elif hashlib.sha256((Path(__file__).resolve().parents[1] / source_file).read_bytes()).hexdigest() != source_hash:
                    errors.append(f"source {source_id}: original/snapshot hash differs")
                if item.get("source_type") != "generated_visual" and not item.get("page_location"):
                    errors.append(f"source {source_id}: precise page/URL location missing")
        approvals = city.get("approvals") or {}
        for role in ("operations", "facts", "rights", "safety", "administrator"):
            record = approvals.get(role) or {}
            if not record.get("reviewed_by") or not record.get("reviewed_at") or record.get("map_sha256") != digest:
                errors.append(f"release requires {role} sign-off")
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("city", type=Path)
    parser.add_argument("--image", required=True, type=Path)
    parser.add_argument("--sources", type=Path, help="city source registry")
    parser.add_argument("--release", action="store_true", help="also require human approval records")
    args = parser.parse_args()
    city = json.loads(args.city.read_text(encoding="utf-8"))
    sources = json.loads(args.sources.read_text(encoding="utf-8")) if args.sources else None
    errors = check_pack(city, args.image, sources, args.release)
    for error in errors:
        print("FAIL:", error)
    if errors:
        raise SystemExit(1)
    print(f"PASS: {city['id']} geometry and {'release' if args.release else 'candidate'} gates")


if __name__ == "__main__":
    main()
