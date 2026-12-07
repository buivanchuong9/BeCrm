"""Calibrated 2D measurement against synthetic scenes of known size.

These prove the geometry, not accuracy on real skin: there is no labelled data.
"""
from __future__ import annotations

import base64
import math

import cv2
import numpy as np
import pytest

from app.calibration import detect_marker
from app.lesion3d import api, measurement
from app.lesion3d.image_io import LesionImageError

PX_PER_MM = 10
WIDTH_MM, HEIGHT_MM = 120, 90
# A 30 x 18 mm ellipse next to a 20 mm card.
AXES_MM = (15.0, 9.0)
CENTRE_MM = (75.0, 45.0)
TRUE_AREA_CM2 = math.pi * AXES_MM[0] * AXES_MM[1] / 100


def _png(image: np.ndarray) -> bytes:
    ok, buffer = cv2.imencode(".png", image)
    assert ok
    return buffer.tobytes()


def scene(tilt: float = 0.0, marker_mm: float = 20.0, marker_id: int = 0, with_marker: bool = True):
    """A flat world in millimetres, optionally seen at an angle. Returns photo and mask."""
    width, height = WIDTH_MM * PX_PER_MM, HEIGHT_MM * PX_PER_MM
    noise = np.random.default_rng(1).normal(0, 6, (height, width, 1))
    photo = np.clip(np.array([150, 175, 215]) + noise, 0, 255).astype(np.uint8)
    centre = (int(CENTRE_MM[0] * PX_PER_MM), int(CENTRE_MM[1] * PX_PER_MM))
    axes = (int(AXES_MM[0] * PX_PER_MM), int(AXES_MM[1] * PX_PER_MM))
    mask = np.zeros((height, width), np.uint8)
    cv2.ellipse(mask, centre, axes, 0, 0, 360, 255, -1)
    photo[mask > 0] = (80, 90, 180)
    if with_marker:
        side = int(marker_mm * PX_PER_MM)
        dictionary = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
        marker = cv2.aruco.generateImageMarker(dictionary, marker_id, side)
        quiet = 40
        x, y = 150, 300
        photo[y - quiet:y + side + quiet, x - quiet:x + side + quiet] = 255
        photo[y:y + side, x:x + side] = marker[..., None]
    if tilt:
        source = np.float32([[0, 0], [width, 0], [width, height], [0, height]])
        # The far edge shrinks, as when the camera leans over the skin.
        target = np.float32([
            [width * tilt, height * tilt], [width * (1 - tilt), height * tilt],
            [width, height], [0, height],
        ])
        matrix = cv2.getPerspectiveTransform(source, target)
        photo = cv2.warpPerspective(photo, matrix, (width, height), borderValue=(150, 175, 215))
        mask = cv2.warpPerspective(mask, matrix, (width, height), flags=cv2.INTER_NEAREST)
    return _png(photo), mask > 0


def run(tilt: float = 0.0, **options):
    photo, mask = scene(tilt, **options)
    return api.run_measurement(photo, _png(mask.astype(np.uint8) * 255))


def test_flat_card_gives_the_true_size():
    result = run()
    physical = result["measurements"]["physical"]
    assert result["calibration"]["status"] == "VALID"
    assert result["measurements"]["reliability"] == "ESTIMATE"
    assert physical["areaCm2"] == pytest.approx(TRUE_AREA_CM2, rel=0.015)
    assert physical["lengthMm"] == pytest.approx(30, abs=0.4)
    assert physical["widthMm"] == pytest.approx(18, abs=0.4)
    # Ramanujan's ellipse perimeter for 15 x 9 mm.
    assert physical["perimeterMm"] == pytest.approx(76.6, rel=0.03)
    assert physical["equivalentDiameterMm"] == pytest.approx(2 * math.sqrt(15 * 9), abs=0.4)


def test_perspective_tilt_is_corrected():
    result = run(tilt=0.12)
    calibration = result["calibration"]
    physical = result["measurements"]["physical"]
    assert calibration["correction"] == "PLANAR_HOMOGRAPHY"
    assert calibration["status"] in ("VALID", "LOW")
    assert physical["areaCm2"] == pytest.approx(TRUE_AREA_CM2, rel=0.03)
    assert physical["lengthMm"] == pytest.approx(30, abs=0.8)
    assert physical["widthMm"] == pytest.approx(18, abs=0.8)
    # A single global scale would be clearly worse on the same scene.
    photo, mask = scene(0.12)
    naive = mask.sum() / detect_marker(photo).px_per_mm ** 2 / 100
    assert abs(physical["areaCm2"] - TRUE_AREA_CM2) < abs(naive - TRUE_AREA_CM2)


def test_uncertainty_is_reported_reproducibly_and_with_its_limits():
    first, second = run()["measurements"], run()["measurements"]
    assert first["uncertainty"] == second["uncertainty"]
    assert 0 < first["uncertainty"]["areaCm2"] < 0.05 * TRUE_AREA_CM2
    assert first["uncertainty"]["source"] == "MARKER_CORNER_LOCALISATION"


def test_without_a_card_there_are_no_millimetres():
    result = run(with_marker=False)
    assert result["calibration"]["status"] == "NONE"
    assert result["measurements"]["physical"] is None
    assert result["measurements"]["uncertainty"] is None
    assert result["measurements"]["reliability"] == "PIXEL_ONLY"
    assert result["measurements"]["pixel"]["area"] == pytest.approx(math.pi * 150 * 90, rel=0.01)


def test_an_unregistered_marker_is_not_assumed_to_be_any_size():
    result = run(marker_id=7)
    assert result["calibration"]["status"] == "NONE"
    assert result["measurements"]["physical"] is None


def test_a_card_too_small_in_the_photo_is_rejected_for_conversion():
    result = run(marker_mm=3.0)
    assert result["calibration"]["status"] in ("INVALID", "NONE")
    assert result["measurements"]["physical"] is None


def test_a_strongly_tilted_card_is_rejected_for_conversion():
    result = run(tilt=0.33)
    assert result["calibration"]["status"] in ("INVALID", "NONE")
    assert result["measurements"]["physical"] is None


def test_calibration_parameters_are_stored_for_audit():
    calibration = run()["calibration"]
    matrix = np.array(calibration["imageToMm"])
    mapped = cv2.perspectiveTransform(np.array(calibration["corners"]).reshape(-1, 1, 2), matrix)
    assert mapped.reshape(-1, 2) == pytest.approx(
        np.array([[0, 0], [20, 0], [20, 20], [0, 20]]), abs=0.05
    )
    assert calibration["correction"] == "AFFINE_SCALE"


def test_a_mask_on_the_card_or_too_small_is_refused():
    photo, mask = scene()
    tiny = np.zeros(mask.shape, np.uint8)
    tiny[10:14, 10:14] = 255
    with pytest.raises(LesionImageError):
        api.run_measurement(photo, _png(tiny))
    card = np.zeros(mask.shape, np.uint8)
    card[320:480, 170:330] = 255
    with pytest.raises(LesionImageError):
        api.run_measurement(photo, _png(card))


def test_an_unusable_photo_is_refused():
    black = _png(np.zeros((900, 1200, 3), np.uint8))
    mask = np.zeros((900, 1200), np.uint8)
    mask[300:600, 300:600] = 255
    with pytest.raises(LesionImageError):
        api.run_measurement(black, _png(mask))


def test_truncated_and_separate_regions_are_flagged():
    mask = np.zeros((200, 200), bool)
    mask[0:40, 20:60] = True
    mask[100:140, 100:140] = True
    result = measurement.measure(mask, None)
    assert result["truncated"] is True
    assert result["regionCount"] == 2
    assert result["pixel"]["area"] == 3200


def test_the_returned_mask_is_the_one_measured():
    result = run()
    decoded = cv2.imdecode(
        np.frombuffer(base64.b64decode(result["maskPngBase64"]), np.uint8), cv2.IMREAD_GRAYSCALE
    )
    assert int((decoded > 127).sum()) == result["measurements"]["pixel"]["area"]
