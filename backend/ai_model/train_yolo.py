import os
from pathlib import Path
from ultralytics import YOLO

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATASET_YAML = REPO_ROOT / "dataset" / "WeedCrop.v1i.yolov5pytorch" / "data.yaml"
DEFAULT_PROJECT_DIR = REPO_ROOT / "backend" / "ai_model" / "runs"


def train_model():
    model = YOLO(os.getenv("YOLO_BASE_MODEL", "yolov8n.pt"))

    dataset_yaml = Path(os.getenv("DATASET_YAML", str(DEFAULT_DATASET_YAML)))
    project_dir = Path(os.getenv("YOLO_RUNS_DIR", str(DEFAULT_PROJECT_DIR)))

    if not dataset_yaml.exists():
        raise FileNotFoundError(
            f"Dataset YAML not found at {dataset_yaml}. Set DATASET_YAML env var to override."
        )

    print(f"Starting YOLOv8n training using dataset: {dataset_yaml}")

    model.train(
        data=str(dataset_yaml),
        epochs=100,
        patience=10,
        batch=16,
        imgsz=640,
        project=str(project_dir),
        name="weed_detection",
        exist_ok=True,
        augment=True,
        mosaic=1.0,
        fliplr=0.5,
        hsv_h=0.015,
        hsv_s=0.7,
        hsv_v=0.4,
        device="",
    )

    print("\nTraining completed successfully!")
    best_weights = project_dir / "weed_detection" / "weights" / "best.pt"
    if best_weights.exists():
        print(f"Best model saved at: {best_weights}")
    else:
        print("Error: best.pt not found.")


if __name__ == "__main__":
    train_model()
