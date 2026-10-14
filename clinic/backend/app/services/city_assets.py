"""城市地图资产包的导入、校验与运行时展示策略。"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import TownCityAsset

ASSET_DIR = Path(__file__).resolve().parents[1] / "data" / "city_assets"
ASSET_STATUS = {0: "draft", 1: "pending", 2: "approved", 3: "rejected", 4: "archived"}
ASSET_STATUS_LABEL = {0: "草稿", 1: "待审核", 2: "已发布", 3: "已驳回", 4: "已归档"}
NPC_ID_BY_NAME = {
    "李时珍": "li-shizhen",
    "老药工": "old-herbalist",
    "安全巡检官": "safety-inspector",
    "经方先生": "clinic-guide",
    "经方医师": "clinic-guide",
    "药膳掌柜": "diet-kitchenkeeper",
    "节气食养师": "seasonal-dietitian",
    "食养师": "seasonal-dietitian",
}
PROVINCE = "广西壮族自治区"


def _read_json(path: Path) -> dict[str, Any]:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError(f"城市资产必须是 JSON 对象: {path.name}")
    return value


def _normalize_spawn(item: dict[str, Any]) -> dict[str, Any]:
    name = str(item.get("name", "未命名 NPC"))[:64]
    return {
        "id": NPC_ID_BY_NAME.get(name, f"city-npc-{hashlib.sha1(name.encode('utf-8')).hexdigest()[:10]}"),
        "name": name,
        "x": int(item.get("x", 0)),
        "y": int(item.get("y", 0)),
        "pixel_x": int(item.get("pixelX", item.get("pixel_x", 0))),
        "pixel_y": int(item.get("pixelY", item.get("pixel_y", 0))),
    }


def normalize_city_asset(path: Path) -> dict[str, Any]:
    """兼容 WorkBuddy 的网格型 JSON 与南宁漫游型 manifest。"""
    raw = _read_json(path)
    city_id = str(raw.get("id") or path.stem).strip().lower()
    if "walkable" in raw:
        world = raw.get("world") or {}
        width = int(raw.get("width", world.get("w", 0)))
        height = int(raw.get("height", world.get("h", 0)))
        tiles_w = int(raw.get("tilesW", 0))
        tiles_h = int(raw.get("tilesH", 0))
        walkable = raw.get("walkable", [])
        features = raw.get("features", [])
        npc_spawns = raw.get("npcSpawns", [])
        description = str(raw.get("description", raw.get("subtitle", "")))
        source_map_image = str(raw.get("mapImage", (raw.get("assets") or {}).get("map", "")))
        name_en = str(raw.get("nameEn", ""))
        source_format = "grid"
    else:
        world = raw.get("world") or {}
        zones = raw.get("zones") or {}
        width = int(world.get("w", 0))
        height = int(world.get("h", 0))
        tiles_w = int(raw.get("tilesW", 0))
        tiles_h = int(raw.get("tilesH", 0))
        walkable = raw.get("walkable", [])
        features = [str(zone.get("name", key)) for key, zone in zones.items() if isinstance(zone, dict)]
        npc_spawns = raw.get("npcSpawns", [])
        description = str(raw.get("subtitle", ""))
        source_map_image = str((raw.get("assets") or {}).get("map", ""))
        name_en = str(raw.get("nameEn", ""))
        source_format = "manifest"

    return {
        "city_id": city_id,
        "hometown": str(raw.get("name", city_id))[:64],
        "province": PROVINCE,
        "name_en": name_en[:64],
        "description": description[:2000],
        "source_map_image": source_map_image[:255],
        "map_image": "",  # 原图未通过版权/水印门禁前，不进入生产资源路径。
        "width": width,
        "height": height,
        "tile_dim": int(raw.get("tileDim", 0)),
        "tiles_w": tiles_w,
        "tiles_h": tiles_h,
        "walkable": walkable if isinstance(walkable, list) else [],
        "features": [str(item)[:64] for item in features if str(item).strip()][:20],
        "npc_spawns": [_normalize_spawn(item) for item in npc_spawns if isinstance(item, dict)][:20],
        "source_refs": [str(r) for r in raw.get("source_refs", []) if str(r).strip()][:10],
        "landmarks": raw.get("landmarks", [])[:20],
        "source_format": source_format,
    }


def validate_city_asset(asset: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    width, height = asset["width"], asset["height"]
    if width <= 0 or height <= 0:
        errors.append("地图尺寸必须为正数")
    grid = asset["walkable"]
    if grid:
        tiles_w, tiles_h = asset["tiles_w"], asset["tiles_h"]
        if len(grid) != tiles_h:
            errors.append(f"walkable 行数应为 {tiles_h}，实际为 {len(grid)}")
        if any(not isinstance(row, list) or len(row) != tiles_w for row in grid):
            errors.append(f"walkable 每行应有 {tiles_w} 个格子")
        if any(cell not in (0, 1) for row in grid if isinstance(row, list) for cell in row):
            errors.append("walkable 只能使用 0/1")
        for spawn in asset["npc_spawns"]:
            x, y = spawn["x"], spawn["y"]
            if not (0 <= x < tiles_w and 0 <= y < tiles_h):
                errors.append(f"NPC {spawn['name']} 出生点越界")
            elif grid[y][x] != 1:
                errors.append(f"NPC {spawn['name']} 出生点位于障碍格")
    elif asset["source_format"] == "grid":
        errors.append("网格型资产缺少 walkable")
    if asset["tiles_w"] and asset["tile_dim"] and asset["width"] != asset["tiles_w"] * asset["tile_dim"]:
        errors.append("地图像素宽度与瓦片尺寸不一致")
    if asset["tiles_h"] and asset["tile_dim"] and asset["height"] != asset["tiles_h"] * asset["tile_dim"]:
        errors.append("地图像素高度与瓦片尺寸不一致")
    return errors


def load_city_asset_files() -> list[tuple[dict[str, Any], str, list[str]]]:
    results = []
    for path in sorted(ASSET_DIR.glob("*.json")):
        asset = normalize_city_asset(path)
        results.append((asset, hashlib.sha256(path.read_bytes()).hexdigest(), validate_city_asset(asset)))
    return results


def seed_city_assets(db: Session) -> None:
    """首次启动导入城市 JSON；源文件变更时重置为草稿，避免绕过重新审核。"""
    for asset, checksum, errors in load_city_asset_files():
        row = db.scalar(select(TownCityAsset).where(TownCityAsset.city_id == asset["city_id"]))
        if row and row.asset_checksum == checksum:
            # A shared NPC alias can be corrected without resetting a reviewed map.
            existing_spawns = _json_list(row.npc_spawns_json)
            if len(existing_spawns) == len(asset["npc_spawns"]) and all(
                {key: old.get(key) for key in ("name", "x", "y", "pixel_x", "pixel_y")}
                == {key: new.get(key) for key in ("name", "x", "y", "pixel_x", "pixel_y")}
                for old, new in zip(existing_spawns, asset["npc_spawns"])
            ) and existing_spawns != asset["npc_spawns"]:
                row.npc_spawns_json = json.dumps(asset["npc_spawns"], ensure_ascii=False)
            continue
        if not row:
            row = TownCityAsset(city_id=asset["city_id"])
            db.add(row)
        row.hometown = asset["hometown"]
        row.province = asset["province"]
        row.name_en = asset["name_en"]
        row.description = asset["description"]
        row.source_map_image = asset["source_map_image"]
        row.map_image = asset["map_image"]
        row.width = asset["width"]
        row.height = asset["height"]
        row.tile_dim = asset["tile_dim"]
        row.tiles_w = asset["tiles_w"]
        row.tiles_h = asset["tiles_h"]
        row.walkable_json = json.dumps(asset["walkable"], ensure_ascii=False)
        row.features_json = json.dumps(asset["features"], ensure_ascii=False)
        row.npc_spawns_json = json.dumps(asset["npc_spawns"], ensure_ascii=False)
        row.source_refs_json = json.dumps(asset.get("source_refs", []), ensure_ascii=False)
        row.asset_checksum = checksum
        row.asset_status = 0
        row.rights_status = "unknown"
        row.watermark_status = "unknown"
        row.fact_check_status = "pending"
        row.review_comment = "导入草稿：" + ("；".join(errors) if errors else "等待补充来源、版权与事实核验")
        row.reviewer_id = None
        row.submitted_at = None
        row.reviewed_at = None
        row.published_at = None


def _json_list(value: str) -> list[Any]:
    try:
        result = json.loads(value or "[]")
        return result if isinstance(result, list) else []
    except json.JSONDecodeError:
        return []


def asset_payload(row: TownCityAsset, include_grid: bool = True) -> dict[str, Any]:
    walkable = _json_list(row.walkable_json)
    features = _json_list(row.features_json)
    npc_spawns = _json_list(row.npc_spawns_json)
    source_refs = _json_list(row.source_refs_json)
    validation_errors = validate_city_asset({
        "width": row.width,
        "height": row.height,
        "tiles_w": row.tiles_w,
        "tiles_h": row.tiles_h,
        "tile_dim": row.tile_dim,
        "walkable": walkable,
        "npc_spawns": npc_spawns,
        "source_format": "grid" if walkable else "manifest",
    })
    gate = {
        "asset_reviewed": row.asset_status == 2,
        "facts_verified": row.fact_check_status == "verified",
        "rights_approved": row.rights_status == "approved",
        "watermark_clear": row.watermark_status in {"clear", "removed"},
        "source_attached": bool(source_refs),
        "map_image_attached": bool(row.map_image),
        "schema_valid": not validation_errors,
    }
    can_publish = all(gate.values())
    return {
        "id": row.id,
        "city_id": row.city_id,
        "hometown": row.hometown,
        "province": row.province,
        "name_en": row.name_en,
        "description": row.description,
        "width": row.width,
        "height": row.height,
        "tile_dim": row.tile_dim,
        "tiles_w": row.tiles_w,
        "tiles_h": row.tiles_h,
        "walkable": walkable if include_grid else [],
        "collision_available": bool(walkable and row.tiles_w and row.tiles_h),
        "features": features,
        "npc_spawns": npc_spawns,
        "map_image": row.map_image if can_publish else None,
        "map_image_available": bool(row.map_image and can_publish),
        "source_map_image": row.source_map_image,
        "asset_status": row.asset_status,
        "asset_status_label": ASSET_STATUS_LABEL.get(row.asset_status, "未知"),
        "asset_status_key": ASSET_STATUS.get(row.asset_status, "unknown"),
        "rights_status": row.rights_status,
        "watermark_status": row.watermark_status,
        "fact_check_status": row.fact_check_status,
        "source_refs": source_refs,
        "validation_errors": validation_errors,
        "publish_gate": gate,
        "public_ready": can_publish,
        "review_comment": row.review_comment,
        "reviewer_id": row.reviewer_id,
        "submitted_at": row.submitted_at.isoformat() if row.submitted_at else None,
        "reviewed_at": row.reviewed_at.isoformat() if row.reviewed_at else None,
        "published_at": row.published_at.isoformat() if row.published_at else None,
        "notice": "当前仅为城市资产预览；未通过事实、版权、去水印和运营审核前，不作为公共地图或城市事实发布。",
    }
