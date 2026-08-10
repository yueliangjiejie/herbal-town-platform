"""CityPack v1 校验器：JSON Schema 验证 + 碰撞网格 BFS 连通性 + 坐标合法性。"""

from __future__ import annotations

import json
from collections import deque
from pathlib import Path
from typing import Any

SCHEMA_PATH = Path(__file__).resolve().parent.parent / "schemas" / "citypack.schema.json"


def load_schema() -> dict[str, Any]:
    return json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))


def _validate_schema(pack: dict[str, Any]) -> list[str]:
    """轻量级 schema 验证（不依赖 jsonschema 库）。"""
    errors: list[str] = []
    schema = load_schema()

    for field in schema.get("required", []):
        if field not in pack:
            errors.append(f"缺少必填字段: {field}")

    if pack.get("schema_version") != "1.0":
        errors.append("schema_version 必须为 '1.0'")

    version = pack.get("version", "")
    if not all(part.isdigit() for part in version.split(".") if part) or len(version.split(".")) != 3:
        errors.append(f"version 格式应为 x.y.z，实际为 '{version}'")

    if pack.get("status") not in ("draft", "pending", "published", "archived"):
        errors.append(f"status 值无效: {pack.get('status')}")

    city_info = pack.get("city_info", {})
    if not city_info.get("name"):
        errors.append("city_info.name 不能为空")
    if not city_info.get("province"):
        errors.append("city_info.province 不能为空")

    return errors


def _validate_collision(pack: dict[str, Any]) -> list[str]:
    """碰撞网格结构 + BFS 连通性验证。"""
    errors: list[str] = []
    collision = pack.get("collision", {})
    grid = collision.get("grid", [])
    if not grid:
        errors.append("collision.grid 不能为空")
        return errors

    tiles_h = len(grid)
    tiles_w = len(grid[0]) if grid else 0
    if tiles_w == 0:
        errors.append("collision.grid 每行不能为空")
        return errors

    for i, row in enumerate(grid):
        if not isinstance(row, list):
            errors.append(f"grid 第 {i} 行不是数组")
            continue
        if len(row) != tiles_w:
            errors.append(f"grid 第 {i} 行长度应为 {tiles_w}，实际为 {len(row)}")
        for j, cell in enumerate(row):
            if cell not in (0, 1):
                errors.append(f"grid[{i}][{j}] 值 {cell} 不合法，只能 0/1")

    # Check spawn points are walkable
    for spawn in collision.get("spawn_points", []):
        x, y = spawn.get("x", -1), spawn.get("y", -1)
        if not (0 <= x < tiles_w and 0 <= y < tiles_h):
            errors.append(f"出生点 ({x},{y}) 越界")
        elif grid[y][x] != 1:
            errors.append(f"出生点 ({x},{y}) 位于障碍格")

    return errors


def _validate_scenes(pack: dict[str, Any]) -> list[str]:
    """场景坐标合法性 + BFS 可达性。"""
    errors: list[str] = []
    collision = pack.get("collision", {})
    grid = collision.get("grid", [])
    if not grid:
        return errors

    tiles_h, tiles_w = len(grid), len(grid[0]) if grid else 0
    # Find first walkable tile as BFS start
    start = None
    for y in range(tiles_h):
        for x in range(tiles_w):
            if grid[y][x] == 1:
                start = (x, y)
                break
        if start:
            break

    reachable: set[tuple[int, int]] = set()
    if start:
        queue = deque([start])
        reachable = {start}
        while queue:
            cx, cy = queue.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = cx + dx, cy + dy
                if 0 <= nx < tiles_w and 0 <= ny < tiles_h and grid[ny][nx] == 1 and (nx, ny) not in reachable:
                    reachable.add((nx, ny))
                    queue.append((nx, ny))

    for scene in pack.get("scenes", []):
        sx, sy = scene.get("x", -1), scene.get("y", -1)
        name = scene.get("name", "?")
        if not (0 <= sx < tiles_w and 0 <= sy < tiles_h):
            errors.append(f"场景 '{name}' 坐标 ({sx},{sy}) 越界")
        elif grid[sy][sx] != 1:
            errors.append(f"场景 '{name}' 坐标 ({sx},{sy}) 位于障碍格")
        elif reachable and (sx, sy) not in reachable:
            errors.append(f"场景 '{name}' 坐标 ({sx},{sy}) 不可达")

    return errors


def _validate_npcs(pack: dict[str, Any]) -> list[str]:
    """NPC 出生点验证。"""
    errors: list[str] = []
    collision = pack.get("collision", {})
    grid = collision.get("grid", [])
    if not grid:
        return errors

    tiles_h, tiles_w = len(grid), len(grid[0]) if grid else 0
    for npc in pack.get("npcs", []):
        x, y = npc.get("x", -1), npc.get("y", -1)
        name = npc.get("name", "?")
        if not (0 <= x < tiles_w and 0 <= y < tiles_h):
            errors.append(f"NPC '{name}' 坐标 ({x},{y}) 越界")
        elif grid[y][x] != 1:
            errors.append(f"NPC '{name}' 坐标 ({x},{y}) 位于障碍格")

    return errors


def _validate_rights(pack: dict[str, Any]) -> list[str]:
    """权利状态验证。"""
    errors: list[str] = []
    rights = pack.get("rights", {})
    if not rights:
        errors.append("rights 不能为空")
        return errors

    for field in ("map_status", "image_status", "font_status", "music_status"):
        if field not in rights:
            errors.append(f"rights.{field} 缺失")

    # Published packs must have clear rights
    if pack.get("status") == "published":
        if rights.get("map_status") not in ("original", "licensed"):
            errors.append("已发布城市包的 map_status 必须为 original 或 licensed")
        if rights.get("watermark_status") not in ("clear", "removed"):
            errors.append("已发布城市包的 watermark_status 必须为 clear 或 removed")

    return errors


def _validate_sources(pack: dict[str, Any]) -> list[str]:
    """来源完整性验证。"""
    errors: list[str] = []
    sources = pack.get("sources", [])
    if pack.get("status") == "published" and not sources:
        errors.append("已发布城市包必须有至少一个来源")

    for i, source in enumerate(sources):
        if not source.get("url"):
            errors.append(f"sources[{i}].url 不能为空")
        if not source.get("title"):
            errors.append(f"sources[{i}].title 不能为空")

    return errors


def validate_citypack(pack: dict[str, Any]) -> dict[str, Any]:
    """完整 CityPack v1 校验，返回 {valid, errors, warnings}。"""
    errors: list[str] = []
    warnings: list[str] = []

    errors.extend(_validate_schema(pack))
    errors.extend(_validate_collision(pack))
    errors.extend(_validate_scenes(pack))
    errors.extend(_validate_npcs(pack))
    errors.extend(_validate_rights(pack))
    errors.extend(_validate_sources(pack))

    # Warnings for non-blocking issues
    if not pack.get("tasks"):
        warnings.append("未定义学习任务")
    if not pack.get("content", {}).get("knowledge_cards"):
        warnings.append("未定义知识卡内容")
    if not pack.get("postcard"):
        warnings.append("未定义像素名片模板")

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "pack_info": {
            "city_id": pack.get("city_id", ""),
            "version": pack.get("version", ""),
            "status": pack.get("status", ""),
            "scene_count": len(pack.get("scenes", [])),
            "npc_count": len(pack.get("npcs", [])),
            "task_count": len(pack.get("tasks", [])),
        },
    }


def convert_legacy_asset(asset: dict[str, Any]) -> dict[str, Any]:
    """将现有城市资产格式转换为 CityPack v1 格式。"""
    walkable = asset.get("walkable", [])
    city_id = asset.get("city_id", "")

    scenes = []
    knowledge_cards = []
    for landmark in asset.get("landmarks", []):
        if isinstance(landmark, dict):
            name = landmark.get("name", "")
            lx = landmark.get("x")
            ly = landmark.get("y")
            card = {
                "id": landmark.get("id", f"{city_id}-{name}"),
                "title": name,
                "type": landmark.get("type", "landmark"),
                "statement": landmark.get("statement", ""),
                "source_url": landmark.get("source_url", ""),
                "source_title": landmark.get("source_title", ""),
                "pixel_inspiration_note": landmark.get("pixel_inspiration_note", ""),
            }
            knowledge_cards.append(card)
            if lx is not None and ly is not None:
                scenes.append({
                    "id": f"{city_id}-{name.replace(' ', '-')}",
                    "name": name,
                    "x": int(lx),
                    "y": int(ly),
                    "landmark": name,
                    "fact_id": card["id"],
                    "interaction_radius": 80,
                    "is_virtual": False,
                })
        else:
            name = str(landmark)
            knowledge_cards.append({"id": f"{city_id}-{name}", "title": name, "type": "landmark"})

    npcs = []
    for spawn in asset.get("npc_spawns", []):
        npcs.append({
            "name": spawn.get("name", ""),
            "x": spawn.get("x", 0),
            "y": spawn.get("y", 0),
            "knowledge_scope": [],
            "medical_boundary": "不诊断、不处方、不输出个体化剂量",
        })

    sources = [{"url": url, "title": url, "type": "government"} for url in asset.get("source_refs", [])]

    return {
        "schema_version": "1.0",
        "city_id": city_id,
        "version": "1.0.0",
        "status": "draft" if asset.get("asset_status", 0) != 2 else "published",
        "published_at": None,
        "city_info": {
            "name": asset.get("hometown", ""),
            "province": asset.get("province", ""),
            "name_en": asset.get("name_en", ""),
            "description": asset.get("description", ""),
        },
        "map": {
            "image": asset.get("map_image", ""),
            "width": asset.get("width", 0),
            "height": asset.get("height", 0),
            "tile_dim": asset.get("tile_dim", 32),
            "tiles_w": asset.get("tiles_w", 0),
            "tiles_h": asset.get("tiles_h", 0),
        },
        "collision": {
            "grid": walkable,
            "walkable_value": 1,
            "spawn_points": [{"x": s["x"], "y": s["y"]} for s in asset.get("npc_spawns", [])],
        },
        "scenes": scenes,
        "npcs": npcs,
        "tasks": [],
        "content": {"knowledge_cards": knowledge_cards},
        "postcard": {},
        "theme": {},
        "sources": sources,
        "rights": {
            "map_status": "pending" if asset.get("rights_status", "unknown") != "approved" else "original",
            "image_status": "pending",
            "font_status": "pending",
            "music_status": "pending",
            "watermark_status": asset.get("watermark_status", "unknown"),
        },
    }
