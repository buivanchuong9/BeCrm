from __future__ import annotations

import os
from pathlib import Path
from threading import Lock

import numpy as np
import torch

from ..settings import AI_ROOT, settings

MODEL_ROOT = Path(os.getenv("AI_LESION3D_MODEL_DIR", AI_ROOT / "model" / "lesion3d"))
SAM_DIR = MODEL_ROOT / "sam2.1-hiera-small"
DEPTH_DIR = MODEL_ROOT / "depth-anything-v2-small"
SAM_NAME = "facebook/sam2.1-hiera-small@ee5bba1d"
DEPTH_NAME = "depth-anything/Depth-Anything-V2-Small-hf@5426e4f0"

_lock = Lock()
_cache: dict[str, object] = {}


def device() -> torch.device:
    if torch.cuda.is_available():
        return torch.device("cuda")
    if settings.require_cuda:
        raise RuntimeError("AI_REQUIRE_CUDA=true but no CUDA device is visible")
    return torch.device("cpu")


def _available(directory: Path) -> bool:
    return (directory / "model.safetensors").is_file() and (directory / "config.json").is_file()


def sam_available() -> bool:
    return _available(SAM_DIR)


def depth_available() -> bool:
    return _available(DEPTH_DIR)


def _load_sam():
    with _lock:
        if "sam" not in _cache:
            from transformers import Sam2Model, Sam2Processor

            processor = Sam2Processor.from_pretrained(SAM_DIR, local_files_only=True)
            model = Sam2Model.from_pretrained(SAM_DIR, local_files_only=True).to(device()).eval()
            _cache["sam"] = (processor, model)
    return _cache["sam"]


def _load_depth():
    with _lock:
        if "depth" not in _cache:
            from transformers import AutoImageProcessor, AutoModelForDepthEstimation

            processor = AutoImageProcessor.from_pretrained(DEPTH_DIR, local_files_only=True)
            model = (
                AutoModelForDepthEstimation.from_pretrained(DEPTH_DIR, local_files_only=True)
                .to(device())
                .eval()
            )
            _cache["depth"] = (processor, model)
    return _cache["depth"]


def sam_predict(
    rgb: np.ndarray,
    points: list[tuple[float, float]],
    labels: list[int],
    box: tuple[float, float, float, float] | None,
) -> list[tuple[np.ndarray, float]]:
    """SAM 2.1 mask candidates for point/box prompts given in pixels of `rgb`."""
    processor, model = _load_sam()
    kwargs: dict[str, object] = {}
    if points:
        kwargs["input_points"] = [[[[float(x), float(y)] for x, y in points]]]
        kwargs["input_labels"] = [[[int(label) for label in labels]]]
    if box:
        kwargs["input_boxes"] = [[[float(value) for value in box]]]
    inputs = processor(images=rgb, return_tensors="pt", **kwargs).to(device())
    with torch.inference_mode():
        outputs = model(**inputs, multimask_output=True)
    masks = processor.post_process_masks(outputs.pred_masks.cpu(), inputs["original_sizes"].cpu())[0]
    scores = outputs.iou_scores.cpu().numpy().reshape(-1)
    return [(masks[0, index].numpy().astype(bool), float(score)) for index, score in enumerate(scores)]


def predict_depth(rgb: np.ndarray) -> np.ndarray:
    """Relative inverse depth (larger = closer to the camera). No physical unit."""
    processor, model = _load_depth()
    inputs = processor(images=rgb, return_tensors="pt").to(device())
    with torch.inference_mode():
        prediction = model(**inputs).predicted_depth
    return prediction[0].cpu().numpy().astype(np.float32)
