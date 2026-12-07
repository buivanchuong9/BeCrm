"""Minimal glTF 2.0 binary writer for one textured surface with a relief morph target."""
from __future__ import annotations

import json
import struct

import numpy as np

FLOAT = 5126
UINT32 = 5125
ARRAY_BUFFER = 34962
ELEMENT_ARRAY_BUFFER = 34963


class _Buffer:
    def __init__(self) -> None:
        self.data = bytearray()
        self.views: list[dict[str, int]] = []
        self.accessors: list[dict[str, object]] = []

    def view(self, payload: bytes, target: int | None = None) -> int:
        self.data.extend(b"\0" * (-len(self.data) % 4))
        entry = {"buffer": 0, "byteOffset": len(self.data), "byteLength": len(payload)}
        if target:
            entry["target"] = target
        self.data.extend(payload)
        self.views.append(entry)
        return len(self.views) - 1

    def vectors(self, array: np.ndarray, bounds: bool = False) -> int:
        values = np.ascontiguousarray(array, dtype=np.float32)
        accessor: dict[str, object] = {
            "bufferView": self.view(values.tobytes(), ARRAY_BUFFER),
            "componentType": FLOAT,
            "count": len(values),
            "type": f"VEC{values.shape[1]}",
        }
        if bounds:
            accessor["min"] = values.min(axis=0).tolist()
            accessor["max"] = values.max(axis=0).tolist()
        self.accessors.append(accessor)
        return len(self.accessors) - 1

    def indices(self, array: np.ndarray) -> int:
        values = np.ascontiguousarray(array, dtype=np.uint32).reshape(-1)
        self.accessors.append(
            {
                "bufferView": self.view(values.tobytes(), ELEMENT_ARRAY_BUFFER),
                "componentType": UINT32,
                "count": len(values),
                "type": "SCALAR",
            }
        )
        return len(self.accessors) - 1


def build_glb(
    *,
    positions: np.ndarray,
    normals: np.ndarray,
    uvs: np.ndarray,
    faces: np.ndarray,
    relief_positions: np.ndarray,
    relief_normals: np.ndarray,
    texture_jpeg: bytes,
    backing_positions: np.ndarray,
    backing_normals: np.ndarray,
    backing_faces: np.ndarray,
    extras: dict[str, object],
) -> bytes:
    """`relief_*` are deltas added when the illustrative relief weight is 1."""
    buffer = _Buffer()
    surface = {
        "attributes": {
            "POSITION": buffer.vectors(positions, bounds=True),
            "NORMAL": buffer.vectors(normals),
            "TEXCOORD_0": buffer.vectors(uvs),
        },
        "indices": buffer.indices(faces),
        "material": 0,
        "targets": [
            {
                "POSITION": buffer.vectors(relief_positions, bounds=True),
                "NORMAL": buffer.vectors(relief_normals),
            }
        ],
    }
    backing = {
        "attributes": {
            "POSITION": buffer.vectors(backing_positions, bounds=True),
            "NORMAL": buffer.vectors(backing_normals),
        },
        "indices": buffer.indices(backing_faces),
        "material": 1,
    }
    image_view = buffer.view(texture_jpeg)
    buffer.data.extend(b"\0" * (-len(buffer.data) % 4))

    document = {
        "asset": {"version": "2.0", "generator": "DermaHealth lesion3d", "extras": extras},
        "scene": 0,
        "scenes": [{"nodes": [0, 1]}],
        "nodes": [
            {"mesh": 0, "name": "observed_surface"},
            {"mesh": 1, "name": "unobserved_backing"},
        ],
        "meshes": [
            {
                "name": "observed_surface",
                "primitives": [surface],
                "weights": [1.0],
                "extras": {"targetNames": ["illustrative_relief"]},
            },
            {"name": "unobserved_backing", "primitives": [backing]},
        ],
        "materials": [
            {
                "name": "photo",
                "pbrMetallicRoughness": {
                    "baseColorTexture": {"index": 0},
                    "metallicFactor": 0,
                    "roughnessFactor": 0.85,
                },
                "doubleSided": False,
            },
            {
                "name": "not_observed",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [0.18, 0.2, 0.23, 1],
                    "metallicFactor": 0,
                    "roughnessFactor": 1,
                },
                "doubleSided": True,
            },
        ],
        "textures": [{"source": 0, "sampler": 0}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
        "images": [{"bufferView": image_view, "mimeType": "image/jpeg"}],
        "buffers": [{"byteLength": len(buffer.data)}],
        "bufferViews": buffer.views,
        "accessors": buffer.accessors,
    }
    json_chunk = json.dumps(document, separators=(",", ":")).encode()
    json_chunk += b" " * (-len(json_chunk) % 4)
    total = 12 + 8 + len(json_chunk) + 8 + len(buffer.data)
    return b"".join(
        (
            struct.pack("<4sII", b"glTF", 2, total),
            struct.pack("<I4s", len(json_chunk), b"JSON"),
            json_chunk,
            struct.pack("<I4s", len(buffer.data), b"BIN\0"),
            bytes(buffer.data),
        )
    )
