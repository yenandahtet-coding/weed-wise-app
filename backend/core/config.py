"""Centralized backend configuration loaded from environment variables."""

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

# AI / External APIs
ROBOFLOW_API_KEY: str = os.getenv("ROBOFLOW_API_KEY", "").strip()
ROBOFLOW_MODEL_URL: str = os.getenv(
    "ROBOFLOW_MODEL_URL",
    "https://detect.roboflow.com/weeds-nxe1w/1",
).strip()

GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()
GEMINI_FALLBACK_MODELS: list[str] = [
    m.strip()
    for m in os.getenv(
        "GEMINI_FALLBACK_MODELS",
        "gemini-3.7-flash,gemini-3.5-flash-lite,gemini-flash-latest",
    ).split(",")
    if m.strip()
]

# Local YOLO fallback model
DEFAULT_YOLO_MODEL_PATH = (
    BASE_DIR / "ai_model" / "runs" / "weed_detection" / "weights" / "best.pt"
)
YOLO_MODEL_PATH: str = os.getenv("YOLO_MODEL_PATH", str(DEFAULT_YOLO_MODEL_PATH)).strip()
YOLO_CONFIDENCE_THRESHOLD: float = float(os.getenv("YOLO_CONFIDENCE_THRESHOLD", "0.25"))

# Security & Auth
FIREBASE_PROJECT_ID: str = os.getenv("FIREBASE_PROJECT_ID", "").strip()
_require_auth_env = os.getenv("REQUIRE_AUTH", "").strip().lower()
# Enforce auth automatically whenever FIREBASE_PROJECT_ID is configured, unless explicitly disabled for local dev
REQUIRE_AUTH: bool = (
    _require_auth_env == "true"
    if _require_auth_env in ("true", "false")
    else bool(FIREBASE_PROJECT_ID)
)

# CORS — never combine wildcard "*" with allow_credentials=True
_default_origins = (
    "http://localhost:3000,http://127.0.0.1:3000,"
    "http://localhost:5173,http://127.0.0.1:5173,"
    "http://localhost:8080,http://127.0.0.1:8080,"
    "https://bright-lokum-c0761e.netlify.app"
)
ALLOWED_ORIGINS: list[str] = [
    origin.strip().rstrip("/")
    for origin in os.getenv("ALLOWED_ORIGINS", _default_origins).split(",")
    if origin.strip() and origin.strip() != "*"
]

# Upload & Rate Limits
MAX_UPLOAD_MB: int = int(os.getenv("MAX_UPLOAD_MB", "10"))
MAX_UPLOAD_BYTES: int = MAX_UPLOAD_MB * 1024 * 1024
ALLOWED_IMAGE_MIME_TYPES: frozenset[str] = frozenset(
    {
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "image/bmp",
        "image/gif",
    }
)
RATE_LIMIT_PER_MINUTE: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "20"))
LIVE_PREVIEW_RATE_LIMIT_PER_MINUTE: int = int(
    os.getenv("LIVE_PREVIEW_RATE_LIMIT_PER_MINUTE", "60")
)
