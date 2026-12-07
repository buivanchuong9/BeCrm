from __future__ import annotations

import cv2
import numpy as np

from ..calibration import CalibrationResult

MEASUREMENT_VERSION = "lesion3d-measure/1.0.0"
# Longest/shortest marker side above this means visible perspective tilt.
MAX_SIDE_RATIO = 1.12


def marker_region(calibration: CalibrationResult | None, shape: tuple[int, int]) -> np.ndarray:
    """Pixels covered by the calibration card, which are never lesion."""
    region = np.zeros(shape, dtype=np.uint8)
    if calibration and calibration.corners:
        corners = np.asarray(calibration.corners, dtype=np.float32)
        centre = corners.mean(axis=0)
        # The card has a white quiet zone around the printed square.
        expanded = centre + (corners - centre) * 1.35
        cv2.fillConvexPoly(region, expanded.round().astype(np.int32), 1)
    return region.astype(bool)


def calibration_summary(calibration: CalibrationResult | None) -> dict[str, object]:
    if calibration is None:
        return {
            "method": "NONE",
            "reason": "Không phát hiện thẻ đo DermaHealth (ArUco 20 mm) trong ảnh.",
        }
    return {
        "method": "ARUCO_MARKER",
        "markerId": calibration.marker_id,
        "markerSizeMm": calibration.physical_size_mm,
        "pxPerMm": round(calibration.px_per_mm, 4),
        "sideRatio": round(calibration.side_ratio, 4),
        "label": calibration.label,
    }


def measure(mask: np.ndarray, calibration: CalibrationResult | None) -> dict[str, object]:
    """2D measurements of the accepted mask, in the original photo's pixels.

    Millimetres are only reported when a registered marker was detected. They
    assume the card lies flat in the lesion's plane; skin curvature is ignored.
    """
    binary = mask.astype(np.uint8)
    contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    points = np.concatenate(contours)
    (_, _), (side_a, side_b), _ = cv2.minAreaRect(points)
    # minAreaRect spans pixel centres; add one pixel for the outer extent.
    length_px, width_px = sorted((side_a + 1, side_b + 1), reverse=True)
    area_px = int(binary.sum())

    warnings: list[str] = []
    if mask[0, :].any() or mask[-1, :].any() or mask[:, 0].any() or mask[:, -1].any():
        warnings.append("Vùng tổn thương chạm mép ảnh, số đo có thể bị cắt cụt.")

    physical = None
    if calibration is not None:
        scale = calibration.px_per_mm
        physical = {
            "lengthMm": round(length_px / scale, 1),
            "widthMm": round(width_px / scale, 1),
            "areaCm2": round(area_px / scale**2 / 100, 2),
        }
        warnings.append(
            "Số đo mm là ước tính từ ảnh 2D, giả định thẻ đo nằm sát cùng mặt phẳng với tổn thương."
        )
        if calibration.side_ratio > MAX_SIDE_RATIO:
            warnings.append("Thẻ đo bị nghiêng so với máy ảnh, sai số số đo tăng.")
    else:
        warnings.append("Không có vật chuẩn: chỉ có số đo theo điểm ảnh, không quy đổi sang mm.")

    reliable = calibration is not None and calibration.side_ratio <= MAX_SIDE_RATIO and not (
        mask[0, :].any() or mask[-1, :].any() or mask[:, 0].any() or mask[:, -1].any()
    )
    return {
        "version": MEASUREMENT_VERSION,
        "pixel": {
            "length": round(float(length_px), 1),
            "width": round(float(width_px), 1),
            "area": area_px,
        },
        "physical": physical,
        "reliability": "ESTIMATE" if reliable else "LOW" if physical else "PIXEL_ONLY",
        "notAvailable": {
            "surfaceArea": "Hình học 3D là ước tính từ một ảnh nên không đo diện tích bề mặt.",
            "height": "Ảnh đơn không cho biết độ cao thật của tổn thương.",
            "volume": "Không có phương pháp đáng tin cậy để tính thể tích từ ảnh đơn.",
        },
        "warnings": warnings,
    }
