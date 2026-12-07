from __future__ import annotations

import io

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from ..settings import settings

# Longest side of the texture embedded in the model. Larger textures exceed the
# WebGL limit of common laptop GPUs.
MAX_TEXTURE_SIDE = 4096
MIN_SHORT_SIDE = 480
QUALITY_POLICY_VERSION = "lesion3d-quality/1.0.0"


class LesionImageError(ValueError):
    """The supplied photo or mask cannot be used. The message is shown to users."""


def load_rgb(payload: bytes) -> np.ndarray:
    """Decodes an EXIF-oriented RGB photo at its own resolution."""
    try:
        with Image.open(io.BytesIO(payload)) as source:
            if source.width * source.height > settings.max_image_pixels:
                raise LesionImageError("Ảnh vượt quá số điểm ảnh cho phép.")
            return np.array(ImageOps.exif_transpose(source).convert("RGB"))
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise LesionImageError("Tệp tải lên không phải ảnh hợp lệ.") from exc


def fit_long_side(image: np.ndarray, long_side: int, interpolation: int = cv2.INTER_AREA) -> np.ndarray:
    height, width = image.shape[:2]
    scale = long_side / max(height, width)
    if scale >= 1:
        return image
    size = (max(1, round(width * scale)), max(1, round(height * scale)))
    return cv2.resize(image, size, interpolation=interpolation)


def assess_quality(rgb: np.ndarray) -> dict[str, object]:
    """Capture checks. `blocking` reasons stop reconstruction; the rest warn.

    The thresholds are engineering heuristics, not a validated image-quality model.
    """
    height, width = rgb.shape[:2]
    gray = cv2.cvtColor(fit_long_side(rgb, 1024), cv2.COLOR_RGB2GRAY)
    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(gray.mean() / 255.0)
    dark = float(np.mean(gray <= 8))
    bright = float(np.mean(gray >= 247))

    blocking: list[str] = []
    warnings: list[str] = []
    if min(width, height) < MIN_SHORT_SIDE:
        blocking.append(f"Ảnh quá nhỏ: cạnh ngắn phải từ {MIN_SHORT_SIDE} px.")
    elif min(width, height) < 1000:
        warnings.append("Độ phân giải thấp, phóng to sẽ thấy ít chi tiết.")
    if brightness < 0.14 or dark > 0.5:
        blocking.append("Ảnh thiếu sáng nghiêm trọng.")
    elif brightness < 0.28:
        warnings.append("Ảnh hơi tối.")
    if brightness > 0.9 or bright > 0.3:
        blocking.append("Ảnh cháy sáng nghiêm trọng.")
    elif bright > 0.05:
        warnings.append("Có vùng cháy sáng hoặc phản quang.")
    if sharpness < 8:
        blocking.append("Ảnh quá mờ.")
    elif sharpness < 40:
        warnings.append("Ảnh hơi mờ.")

    return {
        "usable": not blocking,
        "blocking": blocking,
        "warnings": warnings,
        "width": width,
        "height": height,
        "sharpness": round(sharpness, 2),
        "brightness": round(brightness, 4),
        "policyVersion": QUALITY_POLICY_VERSION,
    }


def encode_png(mask: np.ndarray) -> bytes:
    ok, buffer = cv2.imencode(".png", mask.astype(np.uint8) * 255)
    if not ok:
        raise LesionImageError("Không ghi được mask.")
    return buffer.tobytes()


def decode_mask(payload: bytes, width: int, height: int) -> np.ndarray:
    """Reads a user-accepted mask (white = lesion) and maps it onto the photo."""
    try:
        with Image.open(io.BytesIO(payload)) as source:
            if source.format != "PNG" or source.width * source.height > settings.max_image_pixels:
                raise LesionImageError("Mask phải là ảnh PNG hợp lệ.")
            gray = np.asarray(source.convert("L"))
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise LesionImageError("Mask phải là ảnh PNG hợp lệ.") from exc
    mask_ratio = gray.shape[1] / gray.shape[0]
    if abs(mask_ratio - width / height) / (width / height) > 0.02:
        raise LesionImageError("Mask không cùng tỉ lệ khung hình với ảnh gốc.")
    mask = cv2.resize(gray, (width, height), interpolation=cv2.INTER_LINEAR) > 127
    if not mask.any():
        raise LesionImageError("Mask không chứa vùng tổn thương nào.")
    return mask
