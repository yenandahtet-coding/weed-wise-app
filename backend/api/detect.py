"""Weed detection and AI species/herbicide analysis API."""

import asyncio
import base64
import json
import logging
import os
import re
from io import BytesIO
from typing import Any, Optional

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from PIL import Image, UnidentifiedImageError
from ultralytics import YOLO

from core.config import (
    ALLOWED_IMAGE_MIME_TYPES,
    GEMINI_API_KEY,
    GEMINI_FALLBACK_MODELS,
    GEMINI_MODEL,
    MAX_UPLOAD_BYTES,
    MAX_UPLOAD_MB,
    ROBOFLOW_API_KEY,
    ROBOFLOW_MODEL_URL,
    YOLO_CONFIDENCE_THRESHOLD,
    YOLO_MODEL_PATH,
)
from core.security import enforce_rate_limit
from core.weed_knowledge_base import (
    GLOBAL_WEEDS,
    format_weed_output,
    get_unidentified_weed_fallback,
)

logger = logging.getLogger(__name__)
router = APIRouter()

# Classes that represent crops (not weeds) and must NEVER be counted or sprayed as weeds
NON_WEED_CLASSES: frozenset[str] = frozenset(
    {
        "crop",
        "crops",
        "rice",
        "paddy",
        "corn",
        "maize",
        "soybean",
        "wheat",
        "cotton",
        "vegetable",
        "healthy",
    }
)
GENERIC_WEED_LABELS: frozenset[str] = frozenset({"weed", "weeds", "unknown", "plant"})

local_model: Optional[YOLO] = None
if os.path.exists(YOLO_MODEL_PATH):
    try:
        local_model = YOLO(YOLO_MODEL_PATH)
        logger.info("Loaded dedicated local YOLO model from %s (classes: %s)", YOLO_MODEL_PATH, local_model.names)
    except Exception as exc:
        logger.error("Failed to load local YOLO model at %s: %s", YOLO_MODEL_PATH, exc)
else:
    logger.warning("Dedicated YOLO weights not found at %s; local fallback disabled.", YOLO_MODEL_PATH)


def _is_crop_class(class_name: str) -> bool:
    normalized = class_name.strip().lower().replace("_", " ").replace("-", " ")
    if not normalized:
        return False
    if "weed" in normalized:
        return False
    return normalized in NON_WEED_CLASSES or any(tok in NON_WEED_CLASSES for tok in normalized.split())


async def _read_and_validate_image(file: UploadFile) -> tuple[bytes, str, int, int]:
    """Stream-read an uploaded file with strict size cap and Pillow image verification."""
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type not in ALLOWED_IMAGE_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type. Please upload a JPG, PNG, or WEBP image.",
        )

    chunks: list[bytes] = []
    total_bytes = 0
    chunk_size = 256 * 1024  # 256 KB
    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Image exceeds the maximum allowed size of {MAX_UPLOAD_MB} MB.",
            )
        chunks.append(chunk)

    contents = b"".join(chunks)
    if not contents:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )

    def _verify_image(raw: bytes) -> tuple[int, int, str]:
        with Image.open(BytesIO(raw)) as img:
            img.verify()
        with Image.open(BytesIO(raw)) as img:
            width, height = img.size
            fmt = (img.format or "JPEG").lower()
            mime = f"image/{'jpeg' if fmt == 'jpg' else fmt}"
            return width, height, mime

    try:
        img_w, img_h, verified_mime = await asyncio.to_thread(_verify_image, contents)
    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file.",
        )

    if img_w <= 0 or img_h <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image has invalid dimensions.",
        )

    return contents, verified_mime, img_w, img_h


async def _run_roboflow_inference(contents: bytes) -> tuple[list[dict[str, Any]], int, int]:
    """Call Roboflow REST API asynchronously using API key from environment."""
    image_base64 = base64.b64encode(contents).decode("ascii")
    async with httpx.AsyncClient(timeout=15.0) as client:
        rf_res = await client.post(
            ROBOFLOW_MODEL_URL,
            params={"api_key": ROBOFLOW_API_KEY},
            content=image_base64,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        rf_res.raise_for_status()
        data = rf_res.json()

    raw_predictions = data.get("predictions", [])
    image_meta = data.get("image") or {}
    img_w = int(image_meta.get("width") or 0)
    img_h = int(image_meta.get("height") or 0)
    return raw_predictions, img_w, img_h


def _run_local_yolo_sync(contents: bytes) -> tuple[list[dict[str, Any]], int, int]:
    """Run local dedicated weed-detection YOLO model synchronously (called in threadpool)."""
    assert local_model is not None
    with Image.open(BytesIO(contents)) as img:
        rgb_img = img.convert("RGB")
        img_w, img_h = rgb_img.size
        results = local_model(rgb_img, conf=YOLO_CONFIDENCE_THRESHOLD, verbose=False)

    boxes = results[0].boxes
    predictions: list[dict[str, Any]] = []
    if boxes is not None and len(boxes) > 0:
        conf_values = boxes.conf.tolist()
        xywh_values = boxes.xywh.tolist()
        cls_values = boxes.cls.tolist()
        for idx in range(len(boxes)):
            x, y, w, h = xywh_values[idx]
            cls_name = str(local_model.names.get(int(cls_values[idx]), "weed"))
            predictions.append(
                {
                    "x": float(x),
                    "y": float(y),
                    "width": float(w),
                    "height": float(h),
                    "confidence": float(conf_values[idx]),
                    "class": cls_name,
                }
            )
    return predictions, img_w, img_h


def _normalize_gemini_payload(raw_data: dict[str, Any], lang: str) -> dict[str, Any]:
    """Validate and normalize Gemini JSON output so frontend calculations are always safe."""
    herbicide = raw_data.get("herbicide") if isinstance(raw_data.get("herbicide"), dict) else {}

    raw_rate = herbicide.get("ratePerAcre", 0)
    try:
        rate_val = float(raw_rate)
        if not (0 <= rate_val <= 50):
            rate_val = 0.0
    except (TypeError, ValueError):
        rate_val = 0.0

    herb_name = str(herbicide.get("name") or "").strip()
    rate_unit = str(herbicide.get("rateUnit") or "").strip()
    formulation = str(herbicide.get("formulationType") or "").strip().lower()

    if not rate_unit:
        if any(tok in herb_name.upper() for tok in (" WG", " WP", " WDG", " SG", " DF", " GRANULE")):
            rate_unit = "kg/Acre"
            formulation = "granular"
        else:
            rate_unit = "L/Acre"
            formulation = formulation or "liquid"

    return {
        "id": re.sub(r"[^a-z0-9]+", "-", str(raw_data.get("scientific") or raw_data.get("name") or "weed").lower()).strip("-") or "weed",
        "name": str(raw_data.get("name") or ("ပေါင်းပင်" if lang == "my" else "Detected Weed")).strip(),
        "scientific": str(raw_data.get("scientific") or "").strip(),
        "family": str(raw_data.get("family") or "Unknown").strip(),
        "description": str(raw_data.get("description") or "").strip(),
        "herbicide": {
            "name": herb_name or ("ဒေသခံလမ်းညွှန် စစ်ဆေးပါ" if lang == "my" else "Consult Local Label"),
            "activeIngredient": str(herbicide.get("activeIngredient") or "Verify locally").strip(),
            "ratePerAcre": rate_val,
            "rateUnit": rate_unit,
            "formulationType": formulation or "liquid",
            "suitableCrop": str(herbicide.get("suitableCrop") or "").strip(),
            "targetWeed": str(herbicide.get("targetWeed") or "").strip(),
            "applicationMethod": str(herbicide.get("applicationMethod") or "").strip(),
            "usage": str(herbicide.get("usage") or "").strip(),
            "safety": str(herbicide.get("safety") or "").strip(),
        },
        "species_verified": True,
    }


_discovered_gemini_model: Optional[str] = None


async def _discover_available_flash_models(client: httpx.AsyncClient) -> list[str]:
    """Query Gemini v1beta/models to auto-discover working generateContent Flash models."""
    try:
        res = await client.get(
            "https://generativelanguage.googleapis.com/v1beta/models",
            headers={"x-goog-api-key": GEMINI_API_KEY},
        )
        res.raise_for_status()
        models = res.json().get("models") or []
        flash_candidates: list[str] = []
        for m in models:
            name = str(m.get("name") or "")
            methods = m.get("supportedGenerationMethods") or []
            if "generateContent" not in methods:
                continue
            short = name.removeprefix("models/")
            lower = short.lower()
            if "flash" in lower and not any(
                skip in lower for skip in ("tts", "image", "embedding", "live", "audio", "robotics")
            ):
                flash_candidates.append(short)
        # Prefer newest version strings first
        flash_candidates.sort(reverse=True)
        return flash_candidates[:4]
    except Exception as exc:
        logger.warning("Gemini model auto-discovery failed: %s", exc)
        return []


async def _identify_weed_with_gemini(
    contents: bytes,
    mime_type: str,
    lang: str,
    detector_classes: list[str],
) -> Optional[dict[str, Any]]:
    """Call Gemini Vision API asynchronously via REST with model fallback & auto-discovery."""
    global _discovered_gemini_model
    if not GEMINI_API_KEY:
        return None

    target_lang_str = "Myanmar (Burmese)" if lang == "my" else "English"
    specific_hints = [c for c in detector_classes if c.lower() not in GENERIC_WEED_LABELS]
    hint_block = ""
    if specific_hints:
        hint_block = (
            f"\nSupporting detector label hint(s): {', '.join(specific_hints)}. "
            "Rely primarily on visual leaf/stem morphology in the image."
        )

    prompt = f"""You are a global agricultural botanist and agronomist. Identify the most prominent WEED species in this image (ignore healthy crop plants).{hint_block}
Respond ONLY with a valid JSON object matching this exact schema:
{{
  "name": "Common Weed Name in {target_lang_str}",
  "scientific": "Latin Binomial Scientific Name (e.g. Cyperus rotundus)",
  "family": "Botanical Family (e.g. Poaceae, Cyperaceae)",
  "description": "Concise agronomic description in {target_lang_str}",
  "herbicide": {{
    "name": "Recommended Herbicide Formulation in {target_lang_str}",
    "activeIngredient": "Standard International Chemical Active Ingredient (e.g. Glyphosate, 2,4-D, Halosulfuron-methyl)",
    "ratePerAcre": 0.5,
    "rateUnit": "L/Acre or kg/Acre",
    "formulationType": "liquid or granular",
    "suitableCrop": "Suitable Crops in {target_lang_str}",
    "targetWeed": "Target Weeds controlled in {target_lang_str}",
    "applicationMethod": "Application Method in {target_lang_str}",
    "usage": "Usage instructions in {target_lang_str}",
    "safety": "International FAO/EPA safety precautions in {target_lang_str}"
  }}
}}"""

    image_b64 = base64.b64encode(contents).decode("ascii")
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {"inline_data": {"mime_type": mime_type, "data": image_b64}},
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
        },
    }

    initial_models: list[str] = []
    for candidate in [_discovered_gemini_model, GEMINI_MODEL, *GEMINI_FALLBACK_MODELS]:
        if candidate and candidate not in initial_models:
            initial_models.append(candidate)

    async def _try_model(client: httpx.AsyncClient, model_name: str) -> Optional[dict[str, Any]]:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
        res = await client.post(
            url,
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": GEMINI_API_KEY,
            },
            json=payload,
        )
        if res.status_code == 404:
            logger.warning("Gemini model '%s' not found (404), trying fallback model.", model_name)
            return None
        res.raise_for_status()
        body = res.json()
        candidates = body.get("candidates") or []
        if not candidates:
            return None
        parts = (candidates[0].get("content") or {}).get("parts") or []
        text = "".join(p.get("text", "") for p in parts).strip()
        if not text:
            return None
        match = re.search(r"\{.*\}", text, re.DOTALL)
        parsed = json.loads(match.group(0) if match else text)
        if isinstance(parsed, dict):
            return _normalize_gemini_payload(parsed, lang)
        return None

    async with httpx.AsyncClient(timeout=20.0) as client:
        for model_name in initial_models:
            try:
                result = await _try_model(client, model_name)
                if result:
                    _discovered_gemini_model = model_name
                    return result
            except Exception as exc:
                logger.warning("Gemini request failed for model '%s': %s", model_name, exc)

        # If all configured models returned 404/failed, auto-discover active Flash models
        discovered = await _discover_available_flash_models(client)
        for model_name in discovered:
            if model_name in initial_models:
                continue
            try:
                result = await _try_model(client, model_name)
                if result:
                    _discovered_gemini_model = model_name
                    logger.info("Auto-discovered working Gemini model: %s", model_name)
                    return result
            except Exception as exc:
                logger.warning("Gemini request failed for discovered model '%s': %s", model_name, exc)

    return None


def _match_knowledge_base(detector_classes: list[str], lang: str) -> Optional[dict[str, Any]]:
    """Match specific detector class labels against the global weed knowledge base."""
    for cls in detector_classes:
        cls_lower = cls.strip().lower().replace("-", " ").replace("_", " ")
        if not cls_lower or cls_lower in GENERIC_WEED_LABELS:
            continue
        for weed in GLOBAL_WEEDS:
            sci_parts = [p for p in weed["scientific"].lower().split() if len(p) > 3]
            name_parts = [p for p in re.split(r"[\s()/]+", weed["name_en"].lower()) if len(p) > 4]
            if any(part in cls_lower for part in sci_parts) or any(part in cls_lower for part in name_parts):
                return format_weed_output(weed, lang)
    return None


def _estimate_coverage_pct(box_data: list[dict[str, Any]]) -> int:
    """Estimate weed coverage percentage from detected bounding boxes (clamped 0-100)."""
    if not box_data:
        return 0
    total_area_pct = sum(max(0.0, b["w"]) * max(0.0, b["h"]) / 100.0 for b in box_data)
    return int(round(min(100.0, max(1.0, total_area_pct))))


@router.post("/detect")
async def detect_weeds(
    file: UploadFile = File(...),
    lang: str = Query(default="en", pattern="^(en|my)$"),
    skip_llm: bool = Query(default=False),
    _user: Optional[dict] = Depends(enforce_rate_limit),
):
    contents, verified_mime, img_w, img_h = await _read_and_validate_image(file)

    raw_predictions: list[dict[str, Any]] = []
    det_w, det_h = img_w, img_h
    inference_source = "none"

    # 1. Try Roboflow only if ROBOFLOW_API_KEY is configured
    if ROBOFLOW_API_KEY:
        try:
            rf_preds, rf_w, rf_h = await _run_roboflow_inference(contents)
            raw_predictions = rf_preds
            if rf_w > 0 and rf_h > 0:
                det_w, det_h = rf_w, rf_h
            inference_source = "roboflow"
        except Exception as rf_err:
            logger.warning("Roboflow inference failed, falling back to local YOLO: %s", rf_err)

    # 2. Fall back to dedicated local weed YOLO model (never generic COCO weights)
    if inference_source == "none":
        if local_model is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Detection model is temporarily unavailable. Please try again later.",
            )
        try:
            yolo_preds, yolo_w, yolo_h = await asyncio.to_thread(_run_local_yolo_sync, contents)
            raw_predictions = yolo_preds
            if yolo_w > 0 and yolo_h > 0:
                det_w, det_h = yolo_w, yolo_h
            inference_source = "local_yolo"
        except Exception as yolo_err:
            logger.exception("Local YOLO inference error: %s", yolo_err)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to process image for weed detection.",
            )

    # 3. Filter out non-weed classes (especially 'crop' from WeedCrop best.pt)
    weed_predictions: list[dict[str, Any]] = []
    crop_count = 0
    for pred in raw_predictions:
        cls_name = str(pred.get("class") or "weed")
        if _is_crop_class(cls_name):
            crop_count += 1
            continue
        weed_predictions.append(pred)

    weed_count = len(weed_predictions)
    detector_classes = sorted({str(p.get("class") or "weed") for p in weed_predictions})

    confidence = 0
    box_data: list[dict[str, Any]] = []
    gemini_weed_data: Optional[dict[str, Any]] = None
    identification_source = "none"

    if weed_count > 0:
        conf_values = [float(p.get("confidence", 0.0)) for p in weed_predictions]
        confidence = int(round((sum(conf_values) / len(conf_values)) * 100))

        # 4. Identify species with Gemini (skipped during fast live-camera preview frames)
        if not skip_llm:
            gemini_weed_data = await _identify_weed_with_gemini(
                contents=contents,
                mime_type=verified_mime,
                lang=lang,
                detector_classes=detector_classes,
            )
            if gemini_weed_data:
                identification_source = "gemini"

        # 5. Knowledge-base fallback ONLY on a real class match; otherwise honest generic fallback
        if not gemini_weed_data and not skip_llm:
            matched = _match_knowledge_base(detector_classes, lang)
            if matched:
                gemini_weed_data = matched
                identification_source = "knowledge_base"
            else:
                gemini_weed_data = get_unidentified_weed_fallback(lang)
                identification_source = "fallback_generic"

        identified_name = (
            gemini_weed_data.get("name", "Weed")
            if gemini_weed_data and gemini_weed_data.get("species_verified", True)
            else ""
        )

        # Build normalized percentage bounding boxes
        for p in weed_predictions:
            cx = float(p["x"])
            cy = float(p["y"])
            bw = float(p["width"])
            bh = float(p["height"])

            left_pct = max(0.0, min(100.0, ((cx - bw / 2.0) / det_w) * 100.0))
            top_pct = max(0.0, min(100.0, ((cy - bh / 2.0) / det_h) * 100.0))
            width_pct = max(0.0, min(100.0 - left_pct, (bw / det_w) * 100.0))
            height_pct = max(0.0, min(100.0 - top_pct, (bh / det_h) * 100.0))

            raw_cls = str(p.get("class") or "Weed").strip()
            # Preserve specific multi-species labels when the detector provides them;
            # use identified species name when detector only gives generic "weed".
            if raw_cls.lower() not in GENERIC_WEED_LABELS:
                box_label = raw_cls
            elif identified_name:
                box_label = identified_name
            else:
                box_label = "ပေါင်းပင်" if lang == "my" else "Weed"

            box_data.append(
                {
                    "x": round(left_pct, 2),
                    "y": round(top_pct, 2),
                    "w": round(width_pct, 2),
                    "h": round(height_pct, 2),
                    "confidence": int(round(float(p.get("confidence", 0.0)) * 100)),
                    "class_name": box_label,
                }
            )

    coverage_pct = _estimate_coverage_pct(box_data)

    if weed_count == 0:
        severity = "Low"
        dosage = "No weeds detected." if lang == "en" else "ပေါင်းပင် မတွေ့ရှိပါ။"
        recommendation = None
        scientific_name = ""
        active_ingredient = ""
    else:
        if weed_count < 15 and coverage_pct < 20:
            severity = "Low"
        elif weed_count < 40 and coverage_pct < 50:
            severity = "Medium"
        else:
            severity = "High"

        h_info = (gemini_weed_data or {}).get("herbicide") or {}
        scientific_name = (gemini_weed_data or {}).get("scientific", "")
        herbicide_name = h_info.get("name", "Consult local agricultural label")
        active_ingredient = h_info.get("activeIngredient", "Species verification required")
        rate_val = h_info.get("ratePerAcre", 0)
        rate_unit = h_info.get("rateUnit", "L/Acre")
        dosage = (
            f"{rate_val} {rate_unit}"
            if rate_val
            else ("Verify species and product label before spraying." if lang == "en" else "ဆေးမဖျန်းမီ မျိုးစိတ်နှင့် ဆေးဘူးညွှန်ကြားချက် စစ်ဆေးပါ။")
        )
        recommendation = {
            "herbicide_to_use": herbicide_name,
            "active_ingredient": active_ingredient,
            "dosage_instruction": dosage,
        }

    return {
        "filename": file.filename or "image.jpg",
        "has_weeds": weed_count > 0,
        "detected_weeds": weed_count,
        "detected_crops_ignored": crop_count,
        "severity_level": severity,
        "confidence": confidence,
        "coverage_pct": coverage_pct,
        "boxes": box_data,
        "gemini_data": gemini_weed_data,
        "scientific_name": scientific_name,
        "active_ingredient": active_ingredient,
        "inference_source": inference_source,
        "identification_source": identification_source,
        "recommendation": recommendation,
    }
