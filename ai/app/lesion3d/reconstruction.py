"""Textured 2.5D surface from one photo.

Geometry has two separate layers, both estimates:
  1. base: low-frequency shape from a monocular depth model (e.g. limb curvature);
  2. illustrative relief: a morph target that raises the accepted mask and adds
     shading detail. It is a visual aid, not a measured elevation.
Nothing is generated for unseen sides; they get a flat neutral backing.
"""
from __future__ import annotations

import io
import time

import cv2
import numpy as np
from PIL import Image

from . import models
from .glb import build_glb
from .image_io import MAX_TEXTURE_SIDE, fit_long_side
from .mesh_check import check_mesh
from .segmentation import redness_map

ALGORITHM_VERSION = "lesion3d-heightfield/1.0.0"
GRID_LONG_SIDE = 320
# Model units: the photo's long side is 1.
# Gain on the depth variation relative to the depth values, and its hard limit.
BASE_GAIN = 0.25
BASE_LIMIT = 0.18
MASK_RELIEF = 0.016
DETAIL_RELIEF = 0.004
BACKING_DEPTH = 0.04


def _base_height(rgb: np.ndarray, rows: int, cols: int) -> tuple[np.ndarray, str]:
    if not models.depth_available():
        return np.zeros((rows, cols), np.float32), "flat-plane"
    depth = cv2.resize(models.predict_depth(rgb), (cols, rows), interpolation=cv2.INTER_CUBIC)
    scale = float(np.percentile(depth, 98))
    if scale <= 1e-6:
        return np.zeros((rows, cols), np.float32), "depth-anything-v2-small"
    # A fitted plane is camera tilt, not surface shape: remove it.
    y, x = np.mgrid[0:rows, 0:cols]
    design = np.stack([x.ravel(), y.ravel(), np.ones(depth.size)], axis=1)
    coefficients, *_ = np.linalg.lstsq(design, depth.ravel(), rcond=None)
    residual = (depth - (design @ coefficients).reshape(rows, cols)).astype(np.float32)
    residual = cv2.GaussianBlur(residual, (0, 0), GRID_LONG_SIDE * 0.015)
    # Dividing by the depth level (not by the residual's own range) keeps a nearly
    # flat photo nearly flat instead of stretching noise into relief.
    height = np.clip(residual / scale * BASE_GAIN, -BASE_LIMIT, BASE_LIMIT)
    return (height - float(np.median(height))).astype(np.float32), "depth-anything-v2-small"


def _relief_height(rgb: np.ndarray, mask: np.ndarray, rows: int, cols: int) -> np.ndarray:
    small = cv2.resize(rgb, (cols, rows), interpolation=cv2.INTER_AREA)
    inside = cv2.resize(mask.astype(np.float32), (cols, rows), interpolation=cv2.INTER_AREA) > 0.5

    ramp = np.zeros((rows, cols), np.float32)
    if inside.any():
        distance = cv2.distanceTransform(inside.astype(np.uint8), cv2.DIST_L2, 5)
        ramp = np.clip(distance / max(3.0, GRID_LONG_SIDE * 0.02), 0, 1).astype(np.float32)
        ramp = cv2.GaussianBlur(ramp, (0, 0), 2.0)
    redness = np.clip(redness_map(small), 0, None)
    reference = float(np.percentile(redness[inside], 90)) if inside.any() else 0.0
    redness = np.clip(redness / reference, 0, 1) if reference > 1 else np.zeros_like(redness)
    elevation = ramp * (0.35 + 0.65 * redness) * MASK_RELIEF

    gray = cv2.cvtColor(small, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    detail = cv2.GaussianBlur(gray, (0, 0), 0.8) - cv2.GaussianBlur(gray, (0, 0), 6)
    detail = np.clip(detail / 0.12, -1, 1) * DETAIL_RELIEF

    # Fade to zero at the photo border so the surface still meets its backing.
    margin = max(2, GRID_LONG_SIDE // 40)
    y, x = np.mgrid[0:rows, 0:cols]
    edge = np.minimum.reduce([x, y, cols - 1 - x, rows - 1 - y]).astype(np.float32)
    return (elevation + detail) * np.clip(edge / margin, 0, 1)


def _grid_faces(rows: int, cols: int) -> np.ndarray:
    index = np.arange(rows * cols, dtype=np.uint32).reshape(rows, cols)
    top_left, top_right = index[:-1, :-1].ravel(), index[:-1, 1:].ravel()
    bottom_left, bottom_right = index[1:, :-1].ravel(), index[1:, 1:].ravel()
    # Counter-clockwise seen from +Z.
    return np.concatenate(
        [
            np.stack([top_left, bottom_left, top_right], axis=1),
            np.stack([top_right, bottom_left, bottom_right], axis=1),
        ]
    )


def _normals(height: np.ndarray, dx: float, dy: float) -> np.ndarray:
    slope_row, slope_col = np.gradient(height)
    # Rows run downwards while model +Y points up.
    normals = np.dstack([-slope_col / dx, slope_row / dy, np.ones_like(height)])
    normals /= np.linalg.norm(normals, axis=2, keepdims=True)
    return normals.reshape(-1, 3).astype(np.float32)


def _backing(positions: np.ndarray, rows: int, cols: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    index = np.arange(rows * cols).reshape(rows, cols)
    ring = np.concatenate([index[0, :-1], index[:-1, -1], index[-1, :0:-1], index[:0:-1, 0]])
    top = positions[ring]
    floor = float(positions[:, 2].min()) - BACKING_DEPTH
    bottom = top.copy()
    bottom[:, 2] = floor
    count = len(ring)
    vertices = np.concatenate([top, bottom])
    faces = []
    for current in range(count):
        following = (current + 1) % count
        faces.append((current, following, current + count))
        faces.append((following, following + count, current + count))
    # Back cap: a fan around the centre of the floor.
    centre = np.array([[0.0, 0.0, floor]], np.float32)
    vertices = np.concatenate([vertices, centre]).astype(np.float32)
    centre_index = len(vertices) - 1
    for current in range(count):
        faces.append((centre_index, count + current, count + (current + 1) % count))
    faces_array = np.asarray(faces, np.uint32)
    normals = np.zeros_like(vertices)
    a, b, c = (vertices[faces_array[:, i]] for i in range(3))
    face_normals = np.cross(b - a, c - a)
    for column in range(3):
        np.add.at(normals, faces_array[:, column], face_normals)
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
    return vertices, normals.astype(np.float32), faces_array


def reconstruct(rgb: np.ndarray, mask: np.ndarray, px_per_mm: float | None) -> dict[str, object]:
    started = time.monotonic()
    texture = fit_long_side(rgb, MAX_TEXTURE_SIDE)
    texture_height, texture_width = texture.shape[:2]
    long_side = max(texture_height, texture_width)
    cols = max(2, round(texture_width / long_side * GRID_LONG_SIDE))
    rows = max(2, round(texture_height / long_side * GRID_LONG_SIDE))

    base, geometry_source = _base_height(fit_long_side(rgb, 1536), rows, cols)
    relief = _relief_height(fit_long_side(rgb, 1536), mask, rows, cols)

    extent_x, extent_y = texture_width / long_side, texture_height / long_side
    u, v = np.meshgrid(np.linspace(0, 1, cols), np.linspace(0, 1, rows))
    positions = np.dstack([(u - 0.5) * extent_x, (0.5 - v) * extent_y, base]).reshape(-1, 3).astype(np.float32)
    uvs = np.dstack([u, v]).reshape(-1, 2).astype(np.float32)
    dx, dy = extent_x / (cols - 1), extent_y / (rows - 1)
    base_normals = _normals(base, dx, dy)
    relief_positions = np.zeros_like(positions)
    relief_positions[:, 2] = relief.ravel()

    # Re-encoding also strips EXIF (GPS, device) from the exportable model.
    encoded = io.BytesIO()
    Image.fromarray(texture).save(encoded, format="JPEG", quality=94, subsampling=0)

    backing_positions, backing_normals, backing_faces = _backing(positions, rows, cols)
    faces = _grid_faces(rows, cols)
    mm_per_unit = None
    if px_per_mm:
        mm_per_unit = round(max(rgb.shape[:2]) / px_per_mm, 3)
    metadata: dict[str, object] = {
        "representation": "TEXTURED_2_5D",
        # A card fixes the scale across the photo plane only; depth is never metric.
        "geometryCategory": "CALIBRATED_2_5D" if mm_per_unit else "IMAGE_DERIVED_2_5D",
        "metricDepth": False,
        "geometry": "ESTIMATED",
        "geometrySource": geometry_source,
        "depthModel": models.DEPTH_NAME if geometry_source != "flat-plane" else None,
        "reliefSource": "mask-and-shading-heuristic (illustrative, not measured)",
        "unobserved": "Mặt sau và thành bên là nền trung tính, không phải dữ liệu quan sát.",
        "mmPerModelUnit": mm_per_unit,
        "algorithmVersion": ALGORITHM_VERSION,
    }
    # Checked with the illustrative relief at both of its extremes.
    checks = [
        check_mesh([(shape, faces), (backing_positions, backing_faces)])
        for shape in (positions, positions + relief_positions)
    ]
    # The relief fades to zero at the border, so both shapes must close on the backing.
    metadata["meshCheck"] = max(checks, key=lambda item: not item["valid"])
    glb = build_glb(
        positions=positions,
        normals=base_normals,
        uvs=uvs,
        faces=faces,
        relief_positions=relief_positions,
        relief_normals=_normals(base + relief, dx, dy) - base_normals,
        texture_jpeg=encoded.getvalue(),
        backing_positions=backing_positions,
        backing_normals=backing_normals,
        backing_faces=backing_faces,
        extras=metadata,
    )
    metadata.update(
        {
            "vertexCount": int(len(positions) + len(backing_positions)),
            "triangleCount": int(len(faces) + len(backing_faces)),
            "textureWidth": texture_width,
            "textureHeight": texture_height,
            "textureDownscaled": texture_width < rgb.shape[1],
            "modelBytes": len(glb),
            "durationMs": round((time.monotonic() - started) * 1000),
        }
    )
    if geometry_source == "flat-plane":
        metadata["fallbackReason"] = "Chưa cài mô hình độ sâu; bề mặt nền là mặt phẳng."
    return {"glb": glb, "metadata": metadata}
