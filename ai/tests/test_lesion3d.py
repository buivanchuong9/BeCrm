import base64
import io
import json
import struct

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.lesion3d import api, models, segmentation
from app.lesion3d.image_io import LesionImageError, assess_quality, decode_mask, encode_png
from app.main import app

# Synthetic "skin" with a red disc; no patient data is used.
CENTRE, RADIUS = (500, 400), 130


def photo(marker: bool = False, noise: float = 9.0, brightness: int = 0) -> bytes:
    rng = np.random.default_rng(7)
    image = np.full((800, 1000, 3), (196, 152, 128), np.float32) + brightness
    cv2.circle(image, CENTRE, RADIUS, (178 + brightness, 84 + brightness, 82 + brightness), -1)
    image = np.clip(image + rng.normal(0, noise, image.shape), 0, 255).astype(np.uint8)
    if marker:
        # 100 px square printed for the registered 20 mm marker -> 5 px per mm.
        dictionary = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
        square = cv2.aruco.generateImageMarker(dictionary, 0, 100)
        image[40:180, 40:180] = 255
        image[60:160, 60:160] = square[..., None]
    encoded = io.BytesIO()
    Image.fromarray(image).save(encoded, format="JPEG", quality=95)
    return encoded.getvalue()


def disc_mask() -> bytes:
    mask = np.zeros((800, 1000), np.uint8)
    cv2.circle(mask, CENTRE, RADIUS, 1, -1)
    return encode_png(mask > 0)


def mask_of(response: dict) -> np.ndarray:
    raw = np.frombuffer(base64.b64decode(response["maskPngBase64"]), np.uint8)
    return cv2.imdecode(raw, cv2.IMREAD_GRAYSCALE) > 0


def parse_glb(data: bytes) -> tuple[dict, bytes]:
    magic, version, length = struct.unpack_from("<4sII", data)
    assert (magic, version, length) == (b"glTF", 2, len(data))
    json_length = struct.unpack_from("<I", data, 12)[0]
    document = json.loads(data[20 : 20 + json_length])
    return document, data[28 + json_length :]


@pytest.fixture
def without_weights(monkeypatch):
    monkeypatch.setattr(models, "sam_available", lambda: False)
    monkeypatch.setattr(models, "depth_available", lambda: False)
    monkeypatch.setattr(models, "device", lambda: "cpu")


def test_fallback_segmentation_finds_the_red_region(without_weights):
    response = api.run_segmentation(photo(), segmentation.Prompts())
    assert response["method"] == "grabcut-fallback"
    truth = cv2.imdecode(np.frombuffer(disc_mask(), np.uint8), 0) > 0
    mask = mask_of(response)
    assert np.logical_and(mask, truth).sum() / np.logical_or(mask, truth).sum() > 0.8


def test_uniform_skin_yields_no_mask_instead_of_inventing_one(without_weights):
    plain = io.BytesIO()
    noise = np.random.default_rng(1).normal(0, 6, (700, 700, 3))
    Image.fromarray(np.uint8(np.clip(150 + noise, 0, 255))).save(plain, format="PNG")
    response = api.run_segmentation(plain.getvalue(), segmentation.Prompts())
    assert response["method"] == "none"
    assert response["lesionFraction"] == 0


@pytest.mark.skipif(not models.sam_available(), reason="SAM 2 weights not installed")
def test_sam2_segments_a_clicked_disc(monkeypatch):
    monkeypatch.setattr(models, "device", lambda: __import__("torch").device("cpu"))
    response = api.run_segmentation(
        photo(), segmentation.parse_prompts({"points": [{"x": 0.5, "y": 0.5, "label": 1}]})
    )
    truth = cv2.imdecode(np.frombuffer(disc_mask(), np.uint8), 0) > 0
    mask = mask_of(response)
    assert np.logical_and(mask, truth).sum() / np.logical_or(mask, truth).sum() > 0.85


@pytest.mark.parametrize(
    "raw",
    [
        {"points": [{"x": 2, "y": 0.1, "label": 1}]},
        {"points": [{"x": 0.2, "y": 0.1, "label": 5}]},
        {"points": [{"x": 0.2, "y": 0.1, "label": 1}] * 33},
        {"box": [0.5, 0.5, 0.5, 0.9]},
        [1, 2],
    ],
)
def test_invalid_prompts_are_rejected(raw):
    with pytest.raises(LesionImageError):
        segmentation.parse_prompts(raw)


def test_quality_gate_blocks_dark_blurred_and_tiny_photos():
    dark = np.full((800, 800, 3), 10, np.uint8)
    assert not assess_quality(dark)["usable"]
    flat = np.full((800, 800, 3), 128, np.uint8)
    assert "Ảnh quá mờ." in assess_quality(flat)["blocking"]
    tiny = np.random.default_rng(0).integers(0, 255, (200, 200, 3), np.uint8)
    assert not assess_quality(tiny)["usable"]


def test_mask_must_be_non_empty_png_with_the_photo_aspect():
    with pytest.raises(LesionImageError):
        decode_mask(encode_png(np.zeros((800, 1000), bool)), 1000, 800)
    with pytest.raises(LesionImageError):
        decode_mask(encode_png(np.ones((500, 500), bool)), 1000, 800)
    with pytest.raises(LesionImageError):
        decode_mask(b"not a png", 1000, 800)


def test_without_marker_only_pixel_measurements_are_reported(without_weights):
    result = api.run_reconstruction(photo(), disc_mask())
    measurements = result["measurements"]
    assert result["calibration"]["method"] == "NONE"
    assert measurements["physical"] is None
    assert measurements["reliability"] == "PIXEL_ONLY"
    assert measurements["pixel"]["area"] == pytest.approx(np.pi * RADIUS**2, rel=0.02)
    assert result["metadata"]["mmPerModelUnit"] is None


def test_marker_converts_to_millimetres(without_weights):
    result = api.run_reconstruction(photo(marker=True), disc_mask())
    physical = result["measurements"]["physical"]
    # 260 px diameter at 5 px/mm = 52 mm.
    assert physical["lengthMm"] == pytest.approx(52, abs=1.5)
    assert physical["areaCm2"] == pytest.approx(np.pi * 2.6**2, rel=0.04)
    assert result["metadata"]["mmPerModelUnit"] == pytest.approx(200, rel=0.02)


def test_glb_is_textured_has_relief_target_and_a_labelled_backing(without_weights):
    result = api.run_reconstruction(photo(), disc_mask())
    data = base64.b64decode(result["glbBase64"])
    document, binary = parse_glb(data)
    assert document["buffers"][0]["byteLength"] == len(binary)
    assert [node["name"] for node in document["nodes"]] == ["observed_surface", "unobserved_backing"]
    surface = document["meshes"][0]
    assert surface["extras"]["targetNames"] == ["illustrative_relief"]
    image_view = document["bufferViews"][document["images"][0]["bufferView"]]
    texture = Image.open(
        io.BytesIO(binary[image_view["byteOffset"] :][: image_view["byteLength"]])
    )
    assert texture.size == (1000, 800), "texture keeps the photo resolution"
    assert not texture.getexif()
    # Relief is really three-dimensional, and zero-weight leaves the base surface.
    target = document["accessors"][surface["primitives"][0]["targets"][0]["POSITION"]]
    assert target["max"][2] > 0.01
    assert result["metadata"]["geometry"] == "ESTIMATED"
    assert result["metadata"]["geometrySource"] == "flat-plane"
    for mesh in document["meshes"]:
        primitive = mesh["primitives"][0]
        indices = document["accessors"][primitive["indices"]]
        view = document["bufferViews"][indices["bufferView"]]
        values = np.frombuffer(binary, np.uint32, indices["count"], view["byteOffset"])
        assert values.max() < document["accessors"][primitive["attributes"]["POSITION"]]["count"]


def test_endpoints_validate_type_size_and_api_key(monkeypatch, without_weights):
    from app import main
    from app.settings import settings

    client = TestClient(app)
    object.__setattr__(settings, "api_key", "secret")
    try:
        files = {"file": ("a.jpg", photo(), "image/jpeg")}
        assert client.post("/v1/lesion3d/segment", files=files).status_code == 401
        headers = {"X-AI-API-Key": "secret"}
        assert client.post("/v1/lesion3d/segment", files=files, headers=headers).status_code == 200
        wrong = {"file": ("a.gif", b"GIF89a", "image/gif")}
        assert client.post("/v1/lesion3d/segment", files=wrong, headers=headers).status_code == 415
        broken = {"file": ("a.jpg", b"not an image", "image/jpeg")}
        assert client.post("/v1/lesion3d/segment", files=broken, headers=headers).status_code == 400
        huge = {"file": ("a.jpg", b"0" * (settings.max_image_bytes + 1), "image/jpeg")}
        assert client.post("/v1/lesion3d/segment", files=huge, headers=headers).status_code == 413
        assert client.post("/v1/lesion3d/reconstruct", files=files, headers=headers).status_code == 422
    finally:
        object.__setattr__(settings, "api_key", main.settings.__class__().api_key)


def test_smoothing_removes_fray_but_keeps_the_lesion_and_thin_shapes():
    mask = np.zeros((1000, 1000), np.uint8)
    cv2.circle(mask, (500, 500), 200, 1, -1)
    for offset in range(-150, 151, 30):
        cv2.line(mask, (500 + offset, 500), (500 + offset, 760), 1, 3)
    smoothed = segmentation._smooth(mask.astype(bool), [(500, 500)])
    disc = np.zeros_like(mask)
    cv2.circle(disc, (500, 500), 200, 1, -1)
    assert smoothed[720:760].sum() == 0, "hair-thin spurs are gone"
    assert np.logical_and(smoothed, disc > 0).sum() / disc.sum() > 0.98

    thin = np.zeros((1000, 1000), np.uint8)
    cv2.line(thin, (200, 500), (800, 500), 1, 6)
    assert np.array_equal(segmentation._smooth(thin.astype(bool), []), thin.astype(bool))
