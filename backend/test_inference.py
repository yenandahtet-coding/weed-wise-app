"""Manual local YOLO inference smoke script (portable paths)."""

import os
from pathlib import Path
from PIL import Image
from ultralytics import YOLO

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
MODEL_PATH = Path(
    os.getenv(
        "YOLO_MODEL_PATH",
        str(BACKEND_DIR / "ai_model" / "runs" / "weed_detection" / "weights" / "best.pt"),
    )
)
IMG_DIR = Path(
    os.getenv(
        "TEST_IMAGES_DIR",
        str(REPO_ROOT / "dataset" / "WeedCrop.v1i.yolov5pytorch" / "test" / "images"),
    )
)


def main():
    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Model weights not found at {MODEL_PATH}")
    if not IMG_DIR.exists():
        raise FileNotFoundError(f"Test images directory not found at {IMG_DIR}")

    print(f"Loading model from {MODEL_PATH}")
    model = YOLO(str(MODEL_PATH))

    images = [p for p in IMG_DIR.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}]
    if not images:
        print("No images found for testing.")
        return

    test_img = images[0]
    print(f"Testing on {test_img}")
    with Image.open(test_img) as img:
        results = model(img.convert("RGB"), conf=0.25)

    boxes = results[0].boxes
    print(f"Detected {len(boxes)} objects")
    if len(boxes) > 0:
        conf_values = boxes.conf.tolist()
        cls_values = boxes.cls.tolist()
        xywhn_values = boxes.xywhn.tolist()
        for i in range(len(boxes)):
            x, y, w, h = xywhn_values[i]
            left_pct = max(0.0, (x - w / 2)) * 100
            top_pct = max(0.0, (y - h / 2)) * 100
            class_name = model.names[int(cls_values[i])]
            print(
                f"[{i}] {class_name} ({conf_values[i]:.2f}) -> "
                f"x={left_pct:.1f}%, y={top_pct:.1f}%, w={w*100:.1f}%, h={h*100:.1f}%"
            )


if __name__ == "__main__":
    main()
