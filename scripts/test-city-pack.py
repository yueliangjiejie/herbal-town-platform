#!/usr/bin/env python3
"""Regression tests for multi-city geometry and fail-closed publication checks."""

import ast
import copy
import hashlib
import importlib.util
import json
import math
import subprocess
import sys
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("verify_city_pack", ROOT / "scripts/verify-city-pack.py")
verify = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verify)
CITY = ROOT / "docs/city-packs/guilin/guilin.compiled.candidate.json"
SOURCES = ROOT / "docs/city-packs/guilin/sources.candidate.json"
IMAGE = ROOT / "ai-town/assets/candidates/guilin-elephant-trunk-selected.webp"
CONTENT = ROOT / "docs/city-packs/guilin/scene-content.candidate.json"


class CityPackGateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.city = json.loads(CITY.read_text(encoding="utf-8"))
        cls.sources = json.loads(SOURCES.read_text(encoding="utf-8"))

    def test_selected_image_and_all_points_reachable(self):
        self.assertEqual([], verify.check_pack(self.city, IMAGE, self.sources))

    def test_preview_rejects_uncompiled_city_without_collision(self):
        result = subprocess.run([
            sys.executable, str(ROOT / "scripts/serve-city-candidate.py"),
            str(ROOT / "docs/city-packs/guilin/city.candidate.json"),
            "--image", str(IMAGE),
        ], capture_output=True, text=True)
        self.assertNotEqual(0, result.returncode)
        self.assertIn("compiled city JSON", result.stderr)

    def test_pending_candidate_cannot_be_released(self):
        self.assertTrue(verify.check_pack(self.city, IMAGE, self.sources, release=True))

    def test_blocked_npc_is_detected(self):
        city = copy.deepcopy(self.city)
        city["npcSpawns"][0]["pixelX"] = 8
        city["npcSpawns"][0]["pixelY"] = 8
        self.assertTrue(any("NPC 李时珍: blocked" in error for error in verify.check_pack(city, IMAGE, self.sources)))

    def test_city_cannot_silently_replace_shared_npc_sprite(self):
        city = copy.deepcopy(self.city)
        city["npcSpawns"][0]["character"] = "new-guilin-sprite"
        self.assertTrue(any("reuse the 6 shared NPC" in error for error in verify.check_pack(city, IMAGE, self.sources)))

    def test_wrong_grid_size_is_detected(self):
        city = copy.deepcopy(self.city)
        city["walkable"].pop()
        self.assertTrue(any("grid dimensions" in error for error in verify.check_pack(city, IMAGE, self.sources)))

    def test_approved_flags_alone_cannot_publish_empty_content(self):
        city = copy.deepcopy(self.city)
        city["status"] = "approved"
        for zone in city["zones"].values():
            for scene in zone["scenes"]:
                scene["status"] = "approved"
        self.assertTrue(any("versioned content" in error for error in verify.check_pack(city, IMAGE, self.sources, release=True)))

    def test_all_guilin_content_candidates_match_map_and_sources(self):
        content = json.loads(CONTENT.read_text(encoding="utf-8"))
        self.assertEqual("pending_review", content["status"])
        self.assertEqual(3, content["version"])
        scenes = {
            (zone_id, index): scene
            for zone_id, zone in self.city["zones"].items()
            for index, scene in enumerate(zone["scenes"])
        }
        records = {(item["zone_id"], item["scene_index"]): item for item in content["items"]}
        self.assertEqual(12, len(content["items"]))
        self.assertEqual(set(scenes), set(records))
        source_ids = {source["source_id"] for source in self.sources["sources"]}
        for key, item in records.items():
            scene = scenes[key]
            self.assertEqual(scene["id"], item["scene_id"])
            self.assertEqual(scene["name"], item["name"])
            self.assertEqual(scene["art"], item["art"])
            self.assertEqual(scene["source_ids"], item["source_ids"])
            self.assertEqual("pending_review", item["status"])
            self.assertTrue(item["summary"] and item["source"] and item["source_location"] and item["preparation"])
            self.assertTrue(set(item["source_ids"]) <= source_ids)
            self.assertEqual([], item["ingredients"])

    def test_guilin_seed_matches_pending_content(self):
        content = json.loads(CONTENT.read_text(encoding="utf-8"))
        module = ast.parse((ROOT / "clinic/backend/app/services/town_scene_contents.py").read_text(encoding="utf-8"))
        assignment = next(node for node in module.body if isinstance(node, ast.Assign)
                          and any(isinstance(target, ast.Name) and target.id == "GUILIN_SCENE_CATALOG"
                                  for target in node.targets))
        seed = ast.literal_eval(assignment.value)
        expected = [(item["zone_id"], item["scene_index"], item["name"], item["summary"],
                     item["dish_title"], item["preparation"], "；".join(item["source_ids"]))
                    for item in content["items"]]
        self.assertEqual(expected, seed)

    def test_pending_content_is_not_public_asset(self):
        self.assertFalse((ROOT / "ai-town/public/canvas-town/cities/guilin.preview-content.json").exists())
        self.assertFalse((ROOT / "ai-town/dist/canvas-town/cities/guilin.preview-content.json").exists())

    def test_city_picker_names_pending_cities_without_opening_them(self):
        page = (ROOT / "ai-town/public/canvas-town/index.html").read_text(encoding="utf-8")
        self.assertIn('id="currentCityLabel"', page)
        self.assertIn('class="city-btn" data-city="nanning"', page)
        for city_id, name in (("guilin", "桂林"), ("fangchenggang", "防城港"), ("yulin", "玉林")):
            self.assertIn(f'<span class="city-option" data-city="{city_id}">{name} <small>审核中</small></span>', page)
            self.assertNotIn(f'<button class="city-btn" data-city="{city_id}"', page)

    def test_guilin_scene_and_npc_click_centers_do_not_overlap(self):
        points = [
            (scene["id"], scene["x"], scene["y"])
            for zone in self.city["zones"].values() for scene in zone["scenes"]
        ] + [
            (npc["name"], npc["pixelX"], npc["pixelY"])
            for npc in self.city["npcSpawns"]
        ]
        for index, (name, x, y) in enumerate(points):
            for other, ox, oy in points[index + 1:]:
                with self.subTest(first=name, second=other):
                    self.assertGreaterEqual(math.hypot(x - ox, y - oy), 75)

    def test_elephant_hill_story_framing_uses_selected_map_without_icon_cover(self):
        scene = self.city["zones"]["elephant-hill"]["scenes"][0]
        self.assertEqual("hill-observation", scene["id"])
        self.assertEqual({"position": "0% 18%", "showIcon": False}, scene["artFocus"])

    def test_shared_npc_atlas_matches_recorded_source_without_claiming_rights(self):
        source = next(item for item in self.sources["sources"] if item["source_id"] == "src-town-shared-character-atlas-v2")
        self.assertEqual("pending_review", source["status"])
        for path_key, hash_key in (("original_path", "sha256"), ("derived_path", "derived_sha256")):
            path = ROOT / source[path_key]
            self.assertEqual(source[hash_key], hashlib.sha256(path.read_bytes()).hexdigest())

    def test_selected_map_rights_are_verified_only_for_generated_visual(self):
        source = next(item for item in self.sources["sources"] if item["source_id"] == "src-guilin-user-selected-gallery-2026-10-13")
        self.assertEqual("generated_visual", source["source_type"])
        self.assertEqual("verified", source["status"])
        self.assertEqual("owner_approved_for_web_game_screenshots_and_share_images", source["rights_status"])


if __name__ == "__main__":
    unittest.main()
