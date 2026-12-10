"""Unit tests for the Weed Wise FastAPI backend detection & knowledge base logic."""

import sys
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

# Ensure backend directory is importable regardless of working directory
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient  # noqa: E402
from api.detect import (  # noqa: E402
    _estimate_coverage_pct,
    _is_crop_class,
    _match_knowledge_base,
    _normalize_gemini_payload,
)
from core.weed_knowledge_base import get_unidentified_weed_fallback  # noqa: E402
from main import app  # noqa: E402


class TestDetectionHelpers(unittest.TestCase):
    def test_crop_classes_are_filtered_out(self):
        self.assertTrue(_is_crop_class("crop"))
        self.assertTrue(_is_crop_class("Crop"))
        self.assertTrue(_is_crop_class("rice"))
        self.assertTrue(_is_crop_class("healthy_crop"))

        self.assertFalse(_is_crop_class("weed"))
        self.assertFalse(_is_crop_class("barnyard_weed"))
        self.assertFalse(_is_crop_class("Cyperus rotundus"))

    def test_coverage_estimation_is_zero_when_no_boxes(self):
        self.assertEqual(_estimate_coverage_pct([]), 0)
        self.assertEqual(_estimate_coverage_pct([{"w": 50.0, "h": 50.0}]), 25)
        self.assertEqual(
            _estimate_coverage_pct([{"w": 80.0, "h": 80.0}, {"w": 80.0, "h": 80.0}]),
            100,
        )

    def test_normalize_gemini_payload_detects_granular_units_and_bounds_rates(self):
        normalized = _normalize_gemini_payload(
            {
                "name": "Purple Nutsedge",
                "scientific": "Cyperus rotundus",
                "herbicide": {
                    "name": "Halosulfuron-methyl 75% WG",
                    "activeIngredient": "Halosulfuron-methyl",
                    "ratePerAcre": 0.09,
                },
            },
            lang="en",
        )
        self.assertEqual(normalized["herbicide"]["ratePerAcre"], 0.09)
        self.assertEqual(normalized["herbicide"]["rateUnit"], "kg/Acre")
        self.assertEqual(normalized["herbicide"]["formulationType"], "granular")

        # Out-of-bounds / invalid rate clamps safely to 0.0
        bad_rate = _normalize_gemini_payload(
            {"name": "Weed", "herbicide": {"ratePerAcre": 9999}},
            lang="en",
        )
        self.assertEqual(bad_rate["herbicide"]["ratePerAcre"], 0.0)

    def test_generic_weed_label_does_not_falsely_match_cyperus(self):
        self.assertIsNone(_match_knowledge_base(["weed", "weeds"], lang="en"))
        matched = _match_knowledge_base(["echinochloa"], lang="en")
        self.assertIsNotNone(matched)
        self.assertEqual(matched["scientific"], "Echinochloa crus-galli")

    def test_unidentified_fallback_is_safe_and_localized(self):
        en = get_unidentified_weed_fallback("en")
        my = get_unidentified_weed_fallback("my")
        self.assertFalse(en["species_verified"])
        self.assertEqual(en["herbicide"]["ratePerAcre"], 0)
        self.assertFalse(my["species_verified"])
        self.assertNotEqual(en["name"], my["name"])


class TestDetectEndpointValidation(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_health_endpoint(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), {"status": "healthy"})

    @patch("core.security.REQUIRE_AUTH", False)
    def test_rejects_non_image_mime_type(self):
        res = self.client.post(
            "/api/detect",
            files={"file": ("notes.txt", BytesIO(b"not an image"), "text/plain")},
        )
        self.assertEqual(res.status_code, 400)

    @patch("core.security.REQUIRE_AUTH", False)
    def test_rejects_corrupted_image_bytes(self):
        res = self.client.post(
            "/api/detect",
            files={"file": ("fake.jpg", BytesIO(b"corrupted bytes"), "image/jpeg")},
        )
        self.assertEqual(res.status_code, 400)

    @patch("core.security.REQUIRE_AUTH", True)
    def test_requires_bearer_token_when_auth_enabled(self):
        res = self.client.post(
            "/api/detect",
            files={"file": ("test.jpg", BytesIO(b"bytes"), "image/jpeg")},
        )
        self.assertEqual(res.status_code, 401)


if __name__ == "__main__":
    unittest.main()
