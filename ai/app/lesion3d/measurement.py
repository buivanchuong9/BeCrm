"""Calibrated 2D measurement of an accepted lesion mask.

Definitions (all on the visible, projected lesion, never on a 3D surface):
  area                 every mask pixel, each weighted by its size on the card plane
  length               the longest distance between two boundary points (max Feret)
  width                the extent measured at right angles to the length axis
  perimeter            length of the outline after 1 px simplification
  equivalentDiameter   diameter of the circle with the same area

Millimetres come from the four corners of the printed card. A card that shows
measurable tilt is rectified with a homography; an almost square one with an affine
fit, because estimating perspective from a nearly square 20 mm card amplifies corner
noise roughly tenfold (synthetic study in docs/lesion-measurement.md). Skin
curvature, a card on a different plane and lens distortion are not corrected.
"""
from __future__ import annotations

import math

import cv2
import numpy as np

from ..calibration import CalibrationResult

MEASUREMENT_VERSION = "lesion-measure/2.0.0"

# Engineering heuristics for when a card can be trusted; not clinically validated.
MIN_MARKER_SIDE_PX = 40
LOW_MARKER_SIDE_PX = 80
LOW_SIDE_RATIO = 1.15
MAX_SIDE_RATIO = 1.6
LOW_ANGLE_DEG = 10
MAX_ANGLE_DEG = 20
# Above this corner deviation perspective is corrected; below it the affine fit wins.
PERSPECTIVE_ANGLE_DEG = 5.0
LOW_SCALE_SPREAD = 0.05
# Farthest lesion pixel from the card, in card sides, before extrapolation is weak.
FAR_MARKER_SIDES = 5.0
MIN_LESION_PIXELS = 64

# Assumed corner localisation error behind the reported uncertainty.
CORNER_SIGMA_PX = 0.5
UNCERTAINTY_SAMPLES = 200
UNCERTAINTY_PIXELS = 4000

UNCERTAINTY_NOTE = (
    "Khoảng ± chỉ phản ánh sai số định vị 4 góc thẻ (giả định 0,5 px), là mức tối thiểu; "
    "chưa gồm độ cong da, thẻ lệch mặt phẳng, méo ống kính và cách khoanh vùng."
)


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


def _correction(calibration: CalibrationResult) -> str:
    if calibration.angle_deviation_deg > PERSPECTIVE_ANGLE_DEG:
        return "PLANAR_HOMOGRAPHY"
    return "AFFINE_SCALE"


def _to_millimetres(corners: np.ndarray, size_mm: float, correction: str) -> np.ndarray:
    """3x3 matrix taking photo pixels to millimetres on the card plane."""
    square = np.array([[0, 0], [size_mm, 0], [size_mm, size_mm], [0, size_mm]], dtype=np.float64)
    if correction == "PLANAR_HOMOGRAPHY":
        return cv2.getPerspectiveTransform(corners.astype(np.float32), square.astype(np.float32))
    design = np.column_stack([corners.astype(np.float64), np.ones(4)])
    solution = np.linalg.lstsq(design, square, rcond=None)[0].T
    return np.vstack([solution, [0.0, 0.0, 1.0]])


def assess_calibration(calibration: CalibrationResult | None) -> tuple[str, list[str]]:
    """NONE (no card), INVALID (do not convert), LOW (convert with caution) or VALID."""
    if calibration is None:
        return "NONE", [
            "Không phát hiện thẻ đo DermaHealth (ArUco 20 mm). Thẻ phải nằm trọn trong ảnh, "
            "không bị che, không loá và không mờ."
        ]
    rejected: list[str] = []
    cautions: list[str] = []
    if calibration.side_px < MIN_MARKER_SIDE_PX:
        rejected.append("Thẻ đo quá nhỏ trong ảnh. Chụp gần hơn, không dùng zoom số.")
    elif calibration.side_px < LOW_MARKER_SIDE_PX:
        cautions.append("Thẻ đo hơi nhỏ trong ảnh nên sai số tăng.")
    if calibration.side_ratio > MAX_SIDE_RATIO or calibration.angle_deviation_deg > MAX_ANGLE_DEG:
        rejected.append("Thẻ đo bị nghiêng quá nhiều. Chụp vuông góc với mặt da.")
    elif calibration.side_ratio > LOW_SIDE_RATIO or calibration.angle_deviation_deg > LOW_ANGLE_DEG:
        cautions.append("Thẻ đo bị nghiêng so với máy ảnh, sai số số đo tăng.")
    if calibration.scale_spread > LOW_SCALE_SPREAD:
        cautions.append("Các thẻ đo trong ảnh cho tỉ lệ khác nhau, hãy chỉ đặt một thẻ cạnh tổn thương.")
    if rejected:
        return "INVALID", rejected + cautions
    return ("LOW" if cautions else "VALID"), cautions


def calibration_summary(calibration: CalibrationResult | None) -> dict[str, object]:
    status, issues = assess_calibration(calibration)
    if calibration is None:
        return {"method": "NONE", "status": status, "issues": issues, "reason": issues[0]}
    corners = np.asarray(calibration.corners, dtype=np.float64)
    correction = _correction(calibration)
    return {
        "method": "ARUCO_MARKER",
        "correction": correction,
        "status": status,
        "issues": issues,
        "markerId": calibration.marker_id,
        "markerSizeMm": calibration.physical_size_mm,
        "markerSidePx": round(calibration.side_px, 2),
        "markerCount": calibration.marker_count,
        "pxPerMm": round(calibration.px_per_mm, 4),
        "sideRatio": round(calibration.side_ratio, 4),
        "angleDeviationDeg": round(calibration.angle_deviation_deg, 2),
        "corners": [[round(float(x), 2), round(float(y), 2)] for x, y in corners],
        "imageToMm": [
            [float(f"{value:.9g}") for value in row]
            for row in _to_millimetres(corners, calibration.physical_size_mm, correction)
        ],
        "label": calibration.label,
    }


def _project(points: np.ndarray, matrix: np.ndarray) -> np.ndarray:
    return cv2.perspectiveTransform(points.reshape(-1, 1, 2).astype(np.float64), matrix).reshape(-1, 2)


def _area(pixels: np.ndarray, matrix: np.ndarray) -> float | None:
    """Sum of each pixel's size after the projective map (|det H| / |w|^3)."""
    w = matrix[2, 0] * pixels[:, 0] + matrix[2, 1] * pixels[:, 1] + matrix[2, 2]
    if not (np.all(w > 1e-9) or np.all(w < -1e-9)):
        return None  # The lesion would cross the card plane's horizon.
    return float(abs(np.linalg.det(matrix)) * np.sum(1.0 / np.abs(w) ** 3))


def _calipers(boundary: np.ndarray, matrix: np.ndarray) -> tuple[float, float]:
    hull = cv2.convexHull(_project(boundary, matrix).astype(np.float32)).reshape(-1, 2).astype(np.float64)
    gaps = hull[:, None, :] - hull[None, :, :]
    distances = np.hypot(gaps[..., 0], gaps[..., 1])
    first, second = np.unravel_index(int(np.argmax(distances)), distances.shape)
    length = float(distances[first, second])
    axis = gaps[first, second] / max(length, 1e-12)
    across = hull @ np.array([-axis[1], axis[0]])
    return length, float(across.max() - across.min())


def _perimeter(outlines: list[np.ndarray], matrix: np.ndarray) -> float:
    total = 0.0
    for outline in outlines:
        points = _project(outline, matrix)
        total += float(np.linalg.norm(points - np.roll(points, -1, axis=0), axis=1).sum())
    return total


def _shape(area: float, boundary: np.ndarray, outlines: list[np.ndarray], matrix: np.ndarray):
    length, width = _calipers(boundary, matrix)
    return {
        "area": area,
        "length": length,
        "width": width,
        "perimeter": _perimeter(outlines, matrix),
        "equivalentDiameter": 2.0 * math.sqrt(area / math.pi),
    }


def _uncertainty(
    calibration: CalibrationResult, pixels: np.ndarray, boundary: np.ndarray
) -> dict[str, object]:
    """Half-width of the 95% range when the card corners move by CORNER_SIGMA_PX."""
    generator = np.random.default_rng(0)
    sample = pixels[:: max(1, len(pixels) // UNCERTAINTY_PIXELS)]
    scale = len(pixels) / len(sample)
    hull = cv2.convexHull(boundary.astype(np.float32)).reshape(-1, 2).astype(np.float64)
    corners = np.asarray(calibration.corners, dtype=np.float64)
    correction = _correction(calibration)
    values: list[tuple[float, float, float]] = []
    for _ in range(UNCERTAINTY_SAMPLES):
        moved = corners + generator.normal(0.0, CORNER_SIGMA_PX, corners.shape)
        matrix = _to_millimetres(moved, calibration.physical_size_mm, correction)
        area = _area(sample, matrix)
        if area is None:
            continue
        values.append((area * scale, *_calipers(hull, matrix)))
    low, high = np.percentile(np.asarray(values), [2.5, 97.5], axis=0)
    half = (high - low) / 2.0
    return {
        "areaCm2": round(float(half[0]) / 100.0, 3),
        "lengthMm": round(float(half[1]), 2),
        "widthMm": round(float(half[2]), 2),
        "source": "MARKER_CORNER_LOCALISATION",
        "note": UNCERTAINTY_NOTE,
    }


def measure(mask: np.ndarray, calibration: CalibrationResult | None) -> dict[str, object]:
    """2D measurements of the accepted mask, in the original photo's pixels.

    Millimetres are only reported when a registered card was detected well enough.
    """
    binary = mask.astype(np.uint8)
    rows, columns = np.nonzero(binary)
    pixels = np.column_stack([columns, rows]).astype(np.float64)
    contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    # Boundary pixels' own corners, so the extent covers whole pixels.
    corners = np.array([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]])
    boundary = (np.concatenate(contours).reshape(-1, 1, 2) + corners).reshape(-1, 2)
    outlines = [cv2.approxPolyDP(contour, 1.0, True).reshape(-1, 2) for contour in contours]
    pixel = _shape(float(len(pixels)), boundary, outlines, np.eye(3))

    warnings: list[str] = []
    truncated = bool(mask[0, :].any() or mask[-1, :].any() or mask[:, 0].any() or mask[:, -1].any())
    if truncated:
        warnings.append("Vùng tổn thương chạm mép ảnh, số đo có thể bị cắt cụt.")
    if len(contours) > 1:
        warnings.append(f"Vùng khoanh gồm {len(contours)} mảng rời; diện tích là tổng các mảng.")

    status, issues = assess_calibration(calibration)
    physical = None
    uncertainty = None
    distance = None
    if status in ("VALID", "LOW"):
        matrix = _to_millimetres(
            np.asarray(calibration.corners), calibration.physical_size_mm, _correction(calibration)
        )
        area = _area(pixels, matrix)
        if area is None:
            status, issues = "INVALID", [*issues, "Góc chụp quá xiên so với thẻ đo. Chụp vuông góc với mặt da."]
        else:
            shape = _shape(area, boundary, outlines, matrix)
            physical = {
                "areaCm2": round(shape["area"] / 100.0, 2),
                "lengthMm": round(shape["length"], 1),
                "widthMm": round(shape["width"], 1),
                "perimeterMm": round(shape["perimeter"], 1),
                "equivalentDiameterMm": round(shape["equivalentDiameter"], 1),
            }
            uncertainty = _uncertainty(calibration, pixels, boundary)
            centre = np.asarray(calibration.corners).mean(axis=0)
            distance = float(np.linalg.norm(boundary - centre, axis=1).max() / calibration.side_px)
    warnings.extend(issues)
    far = distance is not None and distance > FAR_MARKER_SIDES
    if far:
        warnings.append("Thẻ đo đặt xa tổn thương so với kích thước thẻ. Đặt thẻ sát hơn để giảm sai số.")
    if physical:
        warnings.append("Số đo mm giả định thẻ đo nằm sát, cùng mặt phẳng với tổn thương trên vùng da gần phẳng.")
    else:
        warnings.append("Chỉ có số đo theo điểm ảnh, không quy đổi sang mm.")

    if physical is None:
        reliability = "PIXEL_ONLY"
    else:
        reliability = "ESTIMATE" if status == "VALID" and not truncated and not far else "LOW"
    return {
        "version": MEASUREMENT_VERSION,
        "pixel": {
            "area": int(pixel["area"]),
            "length": round(pixel["length"], 1),
            "width": round(pixel["width"], 1),
            "perimeter": round(pixel["perimeter"], 1),
            "equivalentDiameter": round(pixel["equivalentDiameter"], 1),
        },
        "physical": physical,
        "uncertainty": uncertainty,
        "calibrationStatus": status,
        "markerDistanceSides": None if distance is None else round(distance, 2),
        "regionCount": len(contours),
        "truncated": truncated,
        "reliability": reliability,
        "notAvailable": {
            "surfaceArea": "Đây là diện tích chiếu 2D, không phải diện tích bề mặt cong của da.",
            "height": "Ảnh đơn không cho biết độ cao thật của tổn thương.",
            "volume": "Không có phương pháp đáng tin cậy để tính thể tích từ ảnh đơn.",
        },
        "warnings": warnings,
    }
