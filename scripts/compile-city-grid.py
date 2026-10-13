#!/usr/bin/env python3
"""Rasterize hand-reviewed walk corridors into a private city candidate grid."""

import argparse
import hashlib
import json
import math
from pathlib import Path


def distance_to_segment(x, y, a, b):
    ax, ay = a
    bx, by = b
    length_sq = (bx - ax) ** 2 + (by - ay) ** 2
    t = max(0, min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length_sq)) if length_sq else 0
    return math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)))


def compile_grid(city, paths, image):
    digest = hashlib.sha256(image.read_bytes()).hexdigest()
    width, height = city["world"]["w"], city["world"]["h"]
    tile = city["tileDim"]
    if city["id"] != paths["city_id"] or (width, height, tile) != (
        paths["image_width"], paths["image_height"], paths["tile_dim"]
    ) or digest != paths["image_sha256"]:
        raise ValueError("city/path geometry or selected image hash differs")
    rows, cols = math.ceil(height / tile), math.ceil(width / tile)
    corridors = paths["corridors"]
    if not corridors or any(len(c["points"]) < 2 or c["width"] < 2 * 10 for c in corridors):
        raise ValueError("corridors must be explicit segments at least player-width wide")
    city["walkable"] = [
        [int(any(
            distance_to_segment(x * tile + tile / 2, y * tile + tile / 2, a, b) <= corridor["width"] / 2
            for corridor in corridors
            for a, b in zip(corridor["points"], corridor["points"][1:])
        )) for x in range(cols)] for y in range(rows)
    ]
    city["map_sha256"] = digest
    city["path_source_sha256"] = hashlib.sha256(json.dumps(paths, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    return city


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("city", type=Path, help="private city candidate JSON")
    parser.add_argument("paths", type=Path, help="hand-marked corridor JSON")
    parser.add_argument("--image", required=True, type=Path, help="exact selected map derivative")
    parser.add_argument("--output", required=True, type=Path, help="private compiled candidate path")
    args = parser.parse_args()
    city = json.loads(args.city.read_text(encoding="utf-8"))
    paths = json.loads(args.paths.read_text(encoding="utf-8"))
    compiled = compile_grid(city, paths, args.image)
    grid = compiled.pop("walkable")
    metadata = json.dumps(compiled, ensure_ascii=False, indent=2)
    rows = ",\n".join("    [" + ",".join(map(str, row)) + "]" for row in grid)
    args.output.write_text(metadata[:-2] + ',\n  "walkable": [\n' + rows + "\n  ]\n}\n", encoding="utf-8")
    print(f"{city['id']}: {len(grid[0])}x{len(grid)} collision grid -> {args.output}")


if __name__ == "__main__":
    main()
