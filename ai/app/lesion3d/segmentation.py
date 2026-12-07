from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from . import models
from .image_io import LesionImageError, fit_long_side

SEGMENTATION_VERSION = "lesion3d-segment/1.2.0"
# Masks are proposed and edited at this size; plenty for a lesion boundary.
MASK_LONG_SIDE = 1536
MAX_POINTS = 32
# Automatic proposals outside these limits are discarded instead of shown.
AUTO_MIN_SCORE = 0.5
AUTO_MAX_FRACTION = 0.45
# Observed on real photos: diffuse or faint patches have no edge for the model to find.
UNSURE_SCORE = 0.3
BOX_FILLED = 0.9
# A single click often selects the whole hand, foot or limb.
WIDE_CLICK_FRACTION = 0.12


@dataclass(frozen=True)
class Prompts:
    """Clicks and box in coordinates normalised to 0..1 of the oriented photo."""

    points: tuple[tuple[float, float, int], ...] = ()
    box: tuple[float, float, float, float] | None = None

    @property
    def empty(self) -> bool:
        return not self.points and self.box is None


def parse_prompts(raw: object) -> Prompts:
    def unit(value: object) -> float:
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= 1:
            raise LesionImageError("Toạ độ gợi ý phải nằm trong khoảng 0 đến 1.")
        return float(value)

    if raw is None:
        return Prompts()
    if not isinstance(raw, dict):
        raise LesionImageError("Gợi ý phân đoạn không đúng định dạng.")
    raw_points = raw.get("points") or []
    if not isinstance(raw_points, list) or len(raw_points) > MAX_POINTS:
        raise LesionImageError(f"Tối đa {MAX_POINTS} điểm gợi ý.")
    points = []
    for item in raw_points:
        if not isinstance(item, dict) or item.get("label") not in (0, 1):
            raise LesionImageError("Mỗi điểm cần toạ độ x, y và nhãn 0 hoặc 1.")
        points.append((unit(item.get("x")), unit(item.get("y")), int(item["label"])))
    box = raw.get("box")
    if box is not None:
        if not isinstance(box, list) or len(box) != 4:
            raise LesionImageError("Khung gợi ý cần 4 toạ độ.")
        x0, y0, x1, y1 = (unit(value) for value in box)
        if x1 - x0 < 0.01 or y1 - y0 < 0.01:
            raise LesionImageError("Khung gợi ý quá nhỏ.")
        box = (x0, y0, x1, y1)
    return Prompts(tuple(points), box)


def redness_map(rgb: np.ndarray) -> np.ndarray:
    """How much redder than the surrounding skin each pixel is (CIELAB a*)."""
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)
    a_star = cv2.GaussianBlur(lab[..., 1].astype(np.float32), (0, 0), max(rgb.shape[:2]) / 300)
    return a_star - float(np.median(a_star))


def redness_proposal(rgb: np.ndarray) -> np.ndarray | None:
    """A rough erythema region used only to seed the model when nobody clicked.

    It cannot find lesions that are not redder than the surrounding skin
    (common on darker skin and for hypopigmented lesions): the user then clicks.
    """
    small = fit_long_side(rgb, 512)
    anomaly = np.clip(redness_map(small), 0, None)
    if anomaly.max() < 3:
        return None
    scaled = np.clip(anomaly / np.percentile(anomaly, 99.5) * 255, 0, 255).astype(np.uint8)
    _, binary = cv2.threshold(scaled, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))
    binary = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, kernel, iterations=2)
    binary = cv2.morphologyEx(binary, cv2.MORPH_OPEN, kernel)
    count, labels, stats, centroids = cv2.connectedComponentsWithStats(binary)
    if count <= 1:
        return None
    height, width = binary.shape
    centre = np.array([width / 2, height / 2])

    def score(index: int) -> float:
        distance = np.linalg.norm(centroids[index] - centre) / np.linalg.norm(centre)
        return float(stats[index, cv2.CC_STAT_AREA]) * max(0.15, 1.0 - distance) ** 2

    best = max(range(1, count), key=score)
    area = stats[best, cv2.CC_STAT_AREA] / binary.size
    if area < 0.002 or area > 0.7:
        return None
    # Ringworm clears in the middle: fill the outline of the ring.
    contours, _ = cv2.findContours(
        (labels == best).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
    )
    filled = np.zeros_like(binary)
    cv2.drawContours(filled, [cv2.convexHull(np.concatenate(contours))], -1, 1, cv2.FILLED)
    return cv2.resize(filled, (rgb.shape[1], rgb.shape[0]), interpolation=cv2.INTER_NEAREST) > 0


def _clean(mask: np.ndarray, positives: list[tuple[float, float]]) -> np.ndarray:
    """Keeps the clicked (or largest) region and fills enclosed holes."""
    count, labels, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
    if count <= 1:
        return mask
    keep = {
        int(labels[int(y), int(x)])
        for x, y in positives
        if 0 <= int(y) < mask.shape[0] and 0 <= int(x) < mask.shape[1] and labels[int(y), int(x)]
    }
    if not keep:
        keep = {1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))}
    selected = np.isin(labels, list(keep)).astype(np.uint8)
    contours, _ = cv2.findContours(selected, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    filled = np.zeros_like(selected)
    cv2.drawContours(filled, contours, -1, 1, cv2.FILLED)
    return filled.astype(bool)


def _smooth(mask: np.ndarray, positives: list[tuple[float, float]]) -> np.ndarray:
    """Takes the pixel-level fray and hair-thin spurs off a proposed outline.

    Small or thin lesions are left alone: if smoothing would change the area by more
    than a tenth, or drop a clicked point, the model's own outline is kept.
    """
    radius = max(2, round(max(mask.shape) * 0.006))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (radius * 2 + 1, radius * 2 + 1))
    opened = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_OPEN, kernel)
    smoothed = cv2.GaussianBlur(opened.astype(np.float32), (0, 0), radius) > 0.5
    area = int(mask.sum())
    if area == 0 or abs(int(smoothed.sum()) - area) > area * 0.1:
        return mask
    if any(mask[int(y), int(x)] and not smoothed[int(y), int(x)] for x, y in positives):
        return mask
    return smoothed


def _grabcut(
    rgb: np.ndarray,
    seed: np.ndarray | None,
    points: list[tuple[float, float]],
    labels: list[int],
    box: tuple[float, float, float, float] | None,
) -> np.ndarray:
    """Classical fallback used only when the SAM weights are not installed."""
    height, width = rgb.shape[:2]
    state = np.full((height, width), cv2.GC_PR_BGD, np.uint8)
    if box:
        state[:] = cv2.GC_BGD
        x0, y0, x1, y1 = (int(value) for value in box)
        state[y0:y1, x0:x1] = cv2.GC_PR_FGD
    if seed is not None:
        state[seed] = cv2.GC_PR_FGD
    radius = max(3, max(height, width) // 80)
    for (x, y), label in zip(points, labels):
        cv2.circle(state, (int(x), int(y)), radius, cv2.GC_FGD if label else cv2.GC_BGD, -1)
    foreground = np.isin(state, (cv2.GC_FGD, cv2.GC_PR_FGD))
    if not foreground.any() or foreground.all():
        return foreground
    background_model = np.zeros((1, 65), np.float64)
    foreground_model = np.zeros((1, 65), np.float64)
    cv2.grabCut(rgb[..., ::-1].copy(), state, None, background_model, foreground_model, 5, cv2.GC_INIT_WITH_MASK)
    return np.isin(state, (cv2.GC_FGD, cv2.GC_PR_FGD))


def segment(rgb: np.ndarray, prompts: Prompts, exclude: np.ndarray | None = None) -> dict[str, object]:
    """Proposes a lesion mask. Returns the mask at MASK_LONG_SIDE resolution."""
    work = fit_long_side(rgb, MASK_LONG_SIDE)
    height, width = work.shape[:2]
    points = [(x * (width - 1), y * (height - 1)) for x, y, _ in prompts.points]
    labels = [label for _, _, label in prompts.points]
    box = None
    if prompts.box:
        x0, y0, x1, y1 = prompts.box
        box = (x0 * width, y0 * height, x1 * width, y1 * height)

    warnings: list[str] = []
    seed = None
    if prompts.empty:
        seed = redness_proposal(work)
        if seed is None:
            return {
                "mask": np.zeros((height, width), dtype=bool),
                "method": "none",
                "model": None,
                "score": None,
                "warnings": [
                    "Không tự tìm được vùng đỏ rõ ràng. Hãy bấm vào tổn thương hoặc tô bằng cọ."
                ],
            }
        ys, xs = np.nonzero(seed)
        box = (float(xs.min()), float(ys.min()), float(xs.max()), float(ys.max()))

    score = None
    if models.sam_available():
        candidates = models.sam_predict(work, points, labels, box)
        if seed is not None:
            # Auto mode: prefer the candidate agreeing with the erythema seed.
            def agreement(item: tuple[np.ndarray, float]) -> float:
                mask = _clean(item[0], [])
                union = np.logical_or(mask, seed).sum()
                return item[1] * float(np.logical_and(mask, seed).sum() / max(union, 1))

            mask, score = max(candidates, key=agreement)
        else:
            mask, score = max(candidates, key=lambda item: item[1])
        method = "redness-seed+sam2" if seed is not None else "sam2-prompted"
        model = models.SAM_NAME
        if seed is not None:
            overlap = np.logical_and(mask, seed).sum() / max(np.logical_or(mask, seed).sum(), 1)
            # A confident-looking but wrong outline is worse than none.
            if score < AUTO_MIN_SCORE or mask.mean() > AUTO_MAX_FRACTION or overlap < 0.3:
                mask, score, method = np.zeros((height, width), dtype=bool), None, "none"
                model = None
                warnings.append(
                    "Tự động phân đoạn không đủ tin cậy. Hãy bấm vào tổn thương hoặc tô bằng cọ."
                )
    else:
        mask = _grabcut(work, seed, points, labels, box)
        method, model = "grabcut-fallback", None
        warnings.append("Chưa cài trọng số SAM 2; đang dùng GrabCut, độ chính xác thấp hơn.")

    positives = [point for point, label in zip(points, labels) if label]
    mask = _clean(_smooth(_clean(mask, positives), positives), positives)
    if exclude is not None and exclude.any():
        excluded = cv2.resize(exclude.astype(np.uint8), (width, height), interpolation=cv2.INTER_NEAREST)
        mask = mask & (excluded == 0)

    area = float(mask.mean())
    if models.sam_available() and method == "sam2-prompted":
        box_share = 0.0
        if box:
            box_share = float(mask.sum()) / ((box[2] - box[0]) * (box[3] - box[1]))
        if (score is not None and score < UNSURE_SCORE) or box_share > BOX_FILLED:
            warnings.append(
                "Mô hình không thấy mép rõ ở vùng này, viền có thể chỉ bám theo khung. "
                "Hãy sửa bằng cọ trước khi đo."
            )
        elif not box and area > WIDE_CLICK_FRACTION:
            warnings.append(
                "Vùng khoanh rất rộng. Nếu đó là cả bàn tay, chân chứ không phải tổn thương, "
                "hãy kéo khung quanh tổn thương."
            )
    elif method == "redness-seed+sam2":
        warnings.append("Đề xuất tự động hay khoanh sai. Kiểm tra kỹ, hoặc kéo khung quanh tổn thương.")
    if method != "none" and area < 0.005:
        warnings.append("Vùng tổn thương quá nhỏ trong khung hình, hãy chụp gần hơn hoặc chỉnh mask.")
    if area > 0.75:
        warnings.append("Mask chiếm gần hết ảnh, hãy kiểm tra lại và chụp thấy cả da lành xung quanh.")
    warnings.append("Mask là đề xuất của mô hình tổng quát, chưa được huấn luyện riêng cho nấm da.")
    return {
        "mask": mask,
        "method": method,
        "model": model,
        "score": None if score is None else round(score, 4),
        "warnings": warnings,
    }
