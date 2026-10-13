#!/usr/bin/env python3
"""Regression tests for multi-city geometry and fail-closed publication checks."""

import copy
import importlib.util
import json
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("verify_city_pack", ROOT / "scripts/verify-city-pack.py")
verify = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verify)
CITY = ROOT / "docs/city-packs/guilin/guilin.compiled.candidate.json"
SOURCES = ROOT / "docs/city-packs/guilin/sources.candidate.json"
IMAGE = ROOT / "ai-town/assets/candidates/guilin-elephant-trunk-selected.webp"


class CityPackGateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.city = json.loads(CITY.read_text(encoding="utf-8"))
        cls.sources = json.loads(SOURCES.read_text(encoding="utf-8"))

    def test_selected_image_and_all_points_reachable(self):
        self.assertEqual([], verify.check_pack(self.city, IMAGE, self.sources))

    def test_pending_candidate_cannot_be_released(self):
        self.assertTrue(verify.check_pack(self.city, IMAGE, self.sources, release=True))

    def test_blocked_npc_is_detected(self):
        city = copy.deepcopy(self.city)
        city["npcSpawns"][0]["pixelX"] = 8
        city["npcSpawns"][0]["pixelY"] = 8
        self.assertTrue(any("NPC 李时珍: blocked" in error for error in verify.check_pack(city, IMAGE, self.sources)))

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


if __name__ == "__main__":
    unittest.main()
