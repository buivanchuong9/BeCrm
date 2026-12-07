from __future__ import annotations

import base64
import json
from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from ..calibration import detect_marker
from ..settings import settings
from . import measurement, models, reconstruction, segmentation
from .image_io import LesionImageError, assess_quality, decode_mask, encode_png, load_rgb


async def _read(file: UploadFile, role: str, content_types: set[str]) -> bytes:
    if file.content_type not in content_types:
        raise HTTPException(status_code=415, detail=f"{role}: định dạng tệp không được hỗ trợ.")
    payload = await file.read(settings.max_image_bytes + 1)
    if not payload:
        raise HTTPException(status_code=400, detail=f"{role}: tệp rỗng.")
    if len(payload) > settings.max_image_bytes:
        raise HTTPException(status_code=413, detail=f"{role}: tệp vượt quá dung lượng cho phép.")
    return payload


def run_segmentation(photo: bytes, prompts: segmentation.Prompts) -> dict[str, object]:
    rgb = load_rgb(photo)
    quality = assess_quality(rgb)
    calibration = detect_marker(photo)
    result = segmentation.segment(
        rgb, prompts, measurement.marker_region(calibration, rgb.shape[:2])
    )
    mask = result.pop("mask")
    return {
        **result,
        "maskPngBase64": base64.b64encode(encode_png(mask)).decode("ascii"),
        "maskWidth": int(mask.shape[1]),
        "maskHeight": int(mask.shape[0]),
        "lesionFraction": round(float(mask.mean()), 5),
        "quality": quality,
        "calibration": measurement.calibration_summary(calibration),
        "algorithmVersion": segmentation.SEGMENTATION_VERSION,
    }


def run_reconstruction(photo: bytes, mask_png: bytes) -> dict[str, object]:
    rgb = load_rgb(photo)
    quality = assess_quality(rgb)
    if not quality["usable"]:
        raise LesionImageError(" ".join(quality["blocking"]))
    calibration = detect_marker(photo)
    mask = decode_mask(mask_png, rgb.shape[1], rgb.shape[0])
    mask &= ~measurement.marker_region(calibration, mask.shape)
    if not mask.any():
        raise LesionImageError("Mask chỉ nằm trên thẻ đo, không có vùng tổn thương.")
    built = reconstruction.reconstruct(rgb, mask, calibration.px_per_mm if calibration else None)
    return {
        "glbBase64": base64.b64encode(built["glb"]).decode("ascii"),
        "maskPngBase64": base64.b64encode(encode_png(mask)).decode("ascii"),
        "maskWidth": int(mask.shape[1]),
        "maskHeight": int(mask.shape[0]),
        "metadata": {**built["metadata"], "device": str(models.device())},
        "quality": quality,
        "calibration": measurement.calibration_summary(calibration),
        "measurements": measurement.measure(mask, calibration),
    }


def build_router(semaphore) -> APIRouter:
    router = APIRouter(prefix="/v1/lesion3d")
    photos = {"image/jpeg", "image/png", "image/webp"}

    @router.post("/segment")
    async def segment(
        file: Annotated[UploadFile, File()],
        prompts: Annotated[str | None, Form(max_length=8000)] = None,
    ):
        payload = await _read(file, "ảnh", photos)
        try:
            parsed = segmentation.parse_prompts(json.loads(prompts) if prompts else None)
            async with semaphore:
                return await run_in_threadpool(run_segmentation, payload, parsed)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail="prompts không phải JSON hợp lệ.") from exc
        except LesionImageError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @router.post("/reconstruct")
    async def reconstruct(
        file: Annotated[UploadFile, File()],
        mask: Annotated[UploadFile, File()],
    ):
        payload = await _read(file, "ảnh", photos)
        mask_payload = await _read(mask, "mask", {"image/png"})
        try:
            async with semaphore:
                return await run_in_threadpool(run_reconstruction, payload, mask_payload)
        except LesionImageError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    return router
