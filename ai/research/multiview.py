"""RESEARCH ONLY: can two real photos of the same lesion and card give metric geometry?

    python -m research.multiview first.jpg second.jpg [--out DIR] [--focal-35mm 26]

Not used by the application. Use original camera files: the focal length is read from
their EXIF, which cropping, chat apps and the web uploader remove.

Method: SIFT matches -> essential matrix -> relative camera pose -> triangulation,
scaled by the 20 mm card. Two internal checks need no ground truth: one scale factor has
to explain the card's four sides and two diagonals, and the camera rotation found from
the skin features has to agree with the rotation found from the card alone (on a flat scene
the card has to pick the rotation, so that second check says nothing there). Neither check
is an accuracy figure. Accuracy is computed only against a reference you measured:

    python -m research.multiview a.jpg b.jpg --region 0.4,0.4,0.6,0.6 --reference-height-mm 12.0

The acceptance limits are engineering guesses, not validated thresholds.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import ExifTags, Image

from app.calibration import detect_marker
from app.lesion3d.image_io import assess_quality

LONG_SIDE = 2400
FILM_DIAGONAL_MM = 43.27
MIN_POINTS = 200
MIN_ANGLE_DEG, MAX_ANGLE_DEG = 8.0, 40.0
MAX_REPROJECTION_PX = 1.0
MAX_CARD_ERROR = 0.03
POINT_ERROR_PX = 1.5
# A pose from one small square is itself only good to several degrees (8° seen in a smoke run).
MAX_POSE_DISAGREEMENT_DEG = 10.0
MIN_INLIER_RATIO = 0.3
PLANAR_SHARE = 0.8


def reconstruct_pair(
    k1: np.ndarray, k2: np.ndarray,
    points1: np.ndarray, points2: np.ndarray,
    card1: np.ndarray, card2: np.ndarray,
    card_mm: float,
    region: tuple[float, float, float, float] | None = None,
) -> dict[str, object]:
    """Pixel correspondences and card corners of two views -> geometry in millimetres."""
    norm1 = cv2.undistortPoints(points1.reshape(-1, 1, 2).astype(np.float64), k1, None).reshape(-1, 2)
    norm2 = cv2.undistortPoints(points2.reshape(-1, 1, 2).astype(np.float64), k2, None).reshape(-1, 2)
    identity = np.eye(3)
    essential, inliers = cv2.findEssentialMat(
        norm1, norm2, identity, cv2.RANSAC, 0.999, POINT_ERROR_PX / k1[0, 0]
    )
    if essential is None:
        raise ValueError("Không tìm được tư thế máy ảnh giữa hai ảnh.")
    _, rotation, translation, inliers = cv2.recoverPose(essential[:3], norm1, norm2, identity, mask=inliers)
    keep = inliers.ravel() > 0
    if keep.sum() < 8:
        raise ValueError("Hai ảnh gần như cùng một góc chụp hoặc không khớp được, không dựng được chiều sâu.")
    # Independent pose from the card alone (planar square), compared with the feature pose.
    half = card_mm / 2
    square = np.array([[-half, half, 0], [half, half, 0], [half, -half, 0], [-half, -half, 0]])
    poses = []
    for corners, k in ((card1, k1), (card2, k2)):
        found, rvecs, _, residuals = cv2.solvePnPGeneric(
            square, corners.astype(np.float64), k, None, flags=cv2.SOLVEPNP_IPPE_SQUARE)
        if not found:
            raise ValueError("Không giải được tư thế của thẻ đo.")
        # A nearly frontal square has two mirror solutions with similar residuals: keep both.
        best = float(np.min(residuals))
        poses.append([cv2.Rodrigues(r)[0] for r, e in zip(rvecs, np.ravel(residuals)) if e <= best * 2 + 0.5])

    def disagreement_of(candidate: np.ndarray) -> float:
        return min(
            float(np.degrees(np.arccos(np.clip((np.trace(b @ a.T @ candidate.T) - 1) / 2, -1, 1))))
            for a in poses[0] for b in poses[1])

    disagreement = disagreement_of(rotation)
    pose_source = "ESSENTIAL_MATRIX"
    if disagreement > MAX_POSE_DISAGREEMENT_DEG / 2:
        # On a nearly flat scene two different camera motions explain the same matches.
        # Let the card choose between them; the pose check is then no longer independent.
        homography, flat = cv2.findHomography(norm1, norm2, cv2.RANSAC, POINT_ERROR_PX / k1[0, 0])
        if homography is not None and flat.sum() >= PLANAR_SHARE * keep.sum():
            _, rotations, translations, _ = cv2.decomposeHomographyMat(homography, identity)
            points_h = np.column_stack([norm1, np.ones(len(norm1))])
            for candidate, shift, normal in zip(rotations, translations, cv2.decomposeHomographyMat(homography, identity)[3]):
                in_front = float(np.mean(points_h[flat.ravel() > 0] @ normal.ravel() > 0))
                length = float(np.linalg.norm(shift))
                if in_front > 0.9 and length > 1e-6 and disagreement_of(candidate) < disagreement:
                    rotation, translation = candidate, shift / length
                    disagreement = disagreement_of(candidate)
                    pose_source = "PLANAR_CHOSEN_BY_CARD"
                    keep = flat.ravel() > 0
    first = np.hstack([identity, np.zeros((3, 1))])
    second = np.hstack([rotation, translation])

    def triangulate(a: np.ndarray, b: np.ndarray) -> np.ndarray:
        homogeneous = cv2.triangulatePoints(first, second, a.T, b.T)
        return (homogeneous[:3] / homogeneous[3]).T

    def reproject(points: np.ndarray, k: np.ndarray, pose: np.ndarray) -> np.ndarray:
        camera = points @ pose[:, :3].T + pose[:, 3]
        image = camera @ k.T
        return image[:, :2] / image[:, 2:]

    card_n1 = cv2.undistortPoints(card1.reshape(-1, 1, 2).astype(np.float64), k1, None).reshape(-1, 2)
    card_n2 = cv2.undistortPoints(card2.reshape(-1, 1, 2).astype(np.float64), k2, None).reshape(-1, 2)
    card = triangulate(card_n1, card_n2)
    sides = np.linalg.norm(card - np.roll(card, -1, axis=0), axis=1)
    diagonals = np.linalg.norm(card[:2] - card[2:], axis=1)
    scale = card_mm / float(sides.mean())
    distances = np.concatenate([sides, diagonals]) * scale
    truth = np.array([card_mm] * 4 + [card_mm * np.sqrt(2)] * 2)
    card *= scale

    points = triangulate(norm1[keep], norm2[keep])
    errors = np.maximum(
        np.linalg.norm(reproject(points, k1, first) - points1[keep], axis=1),
        np.linalg.norm(reproject(points, k2, second) - points2[keep], axis=1),
    )
    good = (errors < POINT_ERROR_PX) & (points[:, 2] > 0) & ((points @ rotation.T + translation.ravel())[:, 2] > 0)
    # Points on the printed card say nothing about the skin: leave them out.
    quad = card1.astype(np.float32)
    pixels = points1[keep]
    on_card = np.array([cv2.pointPolygonTest(quad, (float(x), float(y)), False) >= 0 for x, y in pixels], bool)
    inlier_ratio = float(keep.mean())
    good &= ~on_card
    selected = points[good] * scale
    if len(selected) < 8:
        raise ValueError("Quá ít điểm khớp tin cậy giữa hai ảnh.")

    centre2 = (-rotation.T @ translation).ravel() * scale
    towards1 = -selected
    towards2 = centre2 - selected
    cosines = (towards1 * towards2).sum(axis=1) / (
        np.linalg.norm(towards1, axis=1) * np.linalg.norm(towards2, axis=1))
    angle = float(np.median(np.degrees(np.arccos(np.clip(cosines, -1, 1)))))

    # Heights are measured from the plane of the card, positive towards the camera.
    centre = card.mean(axis=0)
    normal = np.linalg.svd(card - centre)[2][2]
    if normal @ centre > 0:
        normal = -normal
    heights = (selected - centre) @ normal

    report = {
        "points": int(len(selected)),
        "inlierRatio": round(inlier_ratio, 3),
        "poseDisagreementDeg": round(disagreement, 2),
        "poseSource": pose_source,
        "medianTriangulationAngleDeg": round(angle, 2),
        "medianReprojectionPx": round(float(np.median(errors[good])), 3),
        "cardMaxError": round(float(np.max(np.abs(distances / truth - 1))), 4),
        "heightFromCardPlaneMm": {
            str(p): round(float(np.percentile(heights, p)), 2) for p in (5, 50, 95)
        },
    }
    problems = []
    if inlier_ratio < MIN_INLIER_RATIO:
        problems.append("Phần lớn điểm khớp sai: hai ảnh chồng lấn kém hoặc cảnh đã thay đổi.")
    if disagreement > MAX_POSE_DISAGREEMENT_DEG:
        problems.append("Tư thế máy ảnh từ da và từ thẻ không khớp nhau.")
    if report["points"] < MIN_POINTS:
        problems.append("Quá ít điểm khớp: da quá trơn, ảnh mờ hoặc loá.")
    if not MIN_ANGLE_DEG <= angle <= MAX_ANGLE_DEG:
        problems.append("Góc giữa hai lần chụp nên khoảng 15–25°.")
    if report["medianReprojectionPx"] > MAX_REPROJECTION_PX:
        problems.append("Điểm chiếu lại lệch nhiều: có chuyển động giữa hai lần chụp.")
    if report["cardMaxError"] > MAX_CARD_ERROR:
        problems.append("Thẻ dựng lại bị méo: hình học không đáng tin.")
    report["acceptable"] = not problems
    report["problems"] = problems
    if region:
        report["region"] = _region_height(selected, points1[keep][good], region)
    return {"report": report, "points": selected, "mask": np.flatnonzero(keep)[good]}


def _region_height(points: np.ndarray, pixels: np.ndarray, region) -> dict[str, object]:
    """Height of the points inside `region` above a plane fitted to the surroundings.

    `region` is x0, y0, x1, y1 in pixels of the first photo. The surroundings (a ring as
    wide as the region) must be flat, which is what the reference protocol provides.
    """
    x0, y0, x1, y1 = region
    inside = (pixels[:, 0] >= x0) & (pixels[:, 0] <= x1) & (pixels[:, 1] >= y0) & (pixels[:, 1] <= y1)
    width, height = x1 - x0, y1 - y0
    ring = ~inside & (np.abs(pixels[:, 0] - (x0 + x1) / 2) <= 1.5 * width) & (
        np.abs(pixels[:, 1] - (y0 + y1) / 2) <= 1.5 * height)
    if inside.sum() < 10 or ring.sum() < 30:
        raise ValueError("Quá ít điểm trong hoặc quanh vùng đã chọn để so với vật mẫu.")
    surround = points[ring]
    weights = np.ones(len(surround))
    for _ in range(10):
        centre = np.average(surround, axis=0, weights=weights)
        normal = np.linalg.svd((surround - centre) * weights[:, None], full_matrices=False)[2][2]
        residual = np.abs((surround - centre) @ normal)
        weights = (residual <= max(0.3, 2.5 * float(np.median(residual)))).astype(float)
    if normal @ centre > 0:
        normal = -normal
    heights = (points[inside] - centre) @ normal
    return {
        "points": int(inside.sum()),
        "medianHeightMm": round(float(np.median(heights)), 2),
        "surroundingPlaneResidualMm": round(float(np.median(residual)), 3),
    }


def _load(path: Path, focal_35mm: float | None):
    payload = path.read_bytes()
    marker = detect_marker(payload)
    if marker is None:
        raise ValueError(f"{path.name}: không thấy thẻ đo.")
    image = cv2.imread(str(path))  # applies the EXIF orientation
    if image is None:
        raise ValueError(f"{path.name}: không đọc được ảnh (HEIC cần đổi sang JPEG, giữ EXIF).")
    if focal_35mm is None:
        with Image.open(path) as source:
            exif = source.getexif().get_ifd(ExifTags.IFD.Exif)
        focal_35mm = float(exif.get(ExifTags.Base.FocalLengthIn35mmFilm) or 0)
        if not focal_35mm:
            raise ValueError(f"{path.name}: ảnh không có tiêu cự trong EXIF; dùng --focal-35mm.")
    quality = assess_quality(cv2.cvtColor(image, cv2.COLOR_BGR2RGB))
    if not quality["usable"]:
        raise ValueError(f"{path.name}: {' '.join(quality['blocking'])}")
    shrink = min(1.0, LONG_SIDE / max(image.shape[:2]))
    image = cv2.resize(image, None, fx=shrink, fy=shrink, interpolation=cv2.INTER_AREA)
    height, width = image.shape[:2]
    focal = focal_35mm / FILM_DIAGONAL_MM * np.hypot(width, height)
    k = np.array([[focal, 0, width / 2], [0, focal, height / 2], [0, 0, 1]])
    return image, k, np.array(marker.corners) * shrink, marker


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("first", type=Path)
    parser.add_argument("second", type=Path)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--focal-35mm", type=float)
    parser.add_argument("--region", help="x0,y0,x1,y1 as fractions of the first photo: top face of the reference object")
    parser.add_argument("--reference-height-mm", type=float, help="height of that object measured with a ruler or caliper")
    args = parser.parse_args()
    if bool(args.region) != (args.reference_height_mm is not None):
        parser.error("--region và --reference-height-mm phải đi cùng nhau")
    try:
        image1, k1, card1, marker1 = _load(args.first, args.focal_35mm)
        image2, k2, card2, marker2 = _load(args.second, args.focal_35mm)
        if marker1.marker_id != marker2.marker_id:
            raise ValueError("Hai ảnh dùng hai thẻ đo khác nhau.")
        sift = cv2.SIFT_create(nfeatures=20000, contrastThreshold=0.01)
        keys1, features1 = sift.detectAndCompute(cv2.cvtColor(image1, cv2.COLOR_BGR2GRAY), None)
        keys2, features2 = sift.detectAndCompute(cv2.cvtColor(image2, cv2.COLOR_BGR2GRAY), None)
        if features1 is None or features2 is None:
            raise ValueError("Ảnh không có chi tiết để khớp.")
        pairs = cv2.BFMatcher().knnMatch(features1, features2, k=2)
        matches = [a for a, b in (p for p in pairs if len(p) == 2) if a.distance < 0.75 * b.distance]
        if len(matches) < 20:
            raise ValueError("Quá ít điểm khớp giữa hai ảnh.")
        points1 = np.array([keys1[m.queryIdx].pt for m in matches])
        points2 = np.array([keys2[m.trainIdx].pt for m in matches])
        region = None
        if args.region:
            height, width = image1.shape[:2]
            x0, y0, x1, y1 = (float(value) for value in args.region.split(","))
            region = (x0 * width, y0 * height, x1 * width, y1 * height)
        result = reconstruct_pair(k1, k2, points1, points2, card1, card2, marker1.physical_size_mm, region)
        if region:
            found = result["report"]["region"]
            found["referenceHeightMm"] = args.reference_height_mm
            found["errorMm"] = round(found["medianHeightMm"] - args.reference_height_mm, 2)
    except (ValueError, OSError) as error:
        raise SystemExit(str(error))
    print(json.dumps({"matches": len(matches), **result["report"]}, ensure_ascii=False, indent=2))
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
        pixels = points1[result["mask"]].astype(int)
        colours = image1[pixels[:, 1], pixels[:, 0], ::-1]
        lines = ["ply", "format ascii 1.0", f"element vertex {len(pixels)}",
                 "property float x", "property float y", "property float z",
                 "property uchar red", "property uchar green", "property uchar blue", "end_header"]
        lines += [f"{x:.3f} {y:.3f} {z:.3f} {r} {g} {b}"
                  for (x, y, z), (r, g, b) in zip(result["points"], colours)]
        (args.out / "points_mm.ply").write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
