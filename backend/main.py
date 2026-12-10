"""FastAPI entrypoint for the Weed Wise / AgriScan AI backend."""

import logging
import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from api.detect import router as detect_router
from core.config import ALLOWED_ORIGINS, FIREBASE_PROJECT_ID, REQUIRE_AUTH, ROBOFLOW_API_KEY

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
# Prevent httpx from logging full request URLs containing query API keys
logging.getLogger("httpx").setLevel(logging.WARNING)
logger = logging.getLogger(__name__)

app = FastAPI(title="Weed Detection API")

# Explicit origin allowlist (never combine "*" with allow_credentials=True)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS", "HEAD"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


if not ROBOFLOW_API_KEY:
    logger.warning("ROBOFLOW_API_KEY is not set; inference will use local YOLO fallback only.")
if not REQUIRE_AUTH:
    logger.warning(
        "REQUIRE_AUTH is disabled (FIREBASE_PROJECT_ID='%s'). Set FIREBASE_PROJECT_ID in production.",
        FIREBASE_PROJECT_ID,
    )

app.include_router(detect_router, prefix="/api")


@app.api_route("/", methods=["GET", "HEAD"])
def read_root():
    return {"status": "ok", "message": "Welcome to Weed Detection Backend API!"}


@app.api_route("/health", methods=["GET", "HEAD"])
def health_check():
    return {"status": "healthy"}


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port)
