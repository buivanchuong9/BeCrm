"""Structural checks on the exported surface. Counts of defects, not a quality score."""
from __future__ import annotations

import numpy as np

# Model units (long side = 1). Vertices closer than this are the same point.
WELD = 1e-6
DEGENERATE_AREA = 1e-12


def check_mesh(parts: list[tuple[np.ndarray, np.ndarray]]) -> dict[str, object]:
    """`parts` are (positions, faces) that together should form one closed surface."""
    offsets = np.cumsum([0] + [len(positions) for positions, _ in parts[:-1]])
    positions = np.concatenate([part[0] for part in parts]).astype(np.float64)
    faces = np.concatenate([part[1].astype(np.int64) + offset for part, offset in zip(parts, offsets)])

    finite = np.isfinite(positions).all(axis=1)
    report: dict[str, object] = {"invalidVertices": int((~finite).sum())}
    if report["invalidVertices"]:
        return {**report, "valid": False}

    _, welded = np.unique(np.round(positions / WELD).astype(np.int64), axis=0, return_inverse=True)
    triangles = welded.reshape(-1)[faces]
    a, b, c = (positions[faces[:, index]] for index in range(3))
    areas = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    degenerate = (areas < DEGENERATE_AREA) | (triangles[:, 0] == triangles[:, 1]) | (
        triangles[:, 1] == triangles[:, 2]) | (triangles[:, 0] == triangles[:, 2])

    solid = triangles[~degenerate]
    edges = np.sort(np.concatenate([solid[:, [0, 1]], solid[:, [1, 2]], solid[:, [2, 0]]]), axis=1)
    _, uses = np.unique(edges, axis=0, return_counts=True)
    report.update(
        {
            "degenerateTriangles": int(degenerate.sum()),
            "openEdges": int((uses == 1).sum()),
            "nonManifoldEdges": int((uses > 2).sum()),
        }
    )
    report["valid"] = not (report["degenerateTriangles"] or report["openEdges"] or report["nonManifoldEdges"])
    return report
