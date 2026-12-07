"""Math of the research two-view tool on projected points with a known answer.

This says nothing about how well real skin photos match; that needs real captures.
"""
import numpy as np
import pytest

from research.multiview import reconstruct_pair

K = np.array([[2000.0, 0, 1000], [0, 2000.0, 750], [0, 0, 1]])


def views(angle_deg: float = 20.0, block_mm: float = 0.0, flat: bool = False):
    rng = np.random.default_rng(3)
    # A 80 x 60 mm patch 200 mm away with a 3 mm raised dome; z points away from the camera.
    xy = rng.uniform((-40, -30), (40, 30), (600, 2))
    bump = 3 * np.clip(1 - np.linalg.norm(xy - (15, 0), axis=1) / 12, 0, None)
    if block_mm:
        bump = np.where(np.all(np.abs(xy - (15, 0)) <= 8, axis=1), block_mm, 0.0)
    if flat:
        bump = np.zeros(len(xy))
    world = np.column_stack([xy, 200 - bump])
    card = np.array([[-35, -10, 200], [-15, -10, 200], [-15, 10, 200], [-35, 10, 200]], float)  # TL, TR, BR, BL
    angle = np.radians(angle_deg)
    rotation = np.array([[np.cos(angle), 0, np.sin(angle)], [0, 1, 0], [-np.sin(angle), 0, np.cos(angle)]])
    pivot = np.array([0, 0, 200.0])

    def project(points, second):
        camera = (points - pivot) @ rotation.T + pivot if second else points
        image = camera @ K.T
        return image[:, :2] / image[:, 2:] + rng.normal(0, 0.2, (len(points), 2))

    return project(world, False), project(world, True), project(card, False), project(card, True)


def test_recovers_millimetres_and_height_above_the_card_plane():
    points1, points2, card1, card2 = views()
    report = reconstruct_pair(K, K, points1, points2, card1, card2, 20.0)["report"]
    assert report["acceptable"], report["problems"]
    assert report["cardMaxError"] < 0.02
    assert report["heightFromCardPlaneMm"]["50"] == pytest.approx(0, abs=0.4)
    assert 0.5 < report["heightFromCardPlaneMm"]["95"] < 3.4


def test_nearly_identical_views_are_not_accepted():
    points1, points2, card1, card2 = views(angle_deg=2.0)
    report = reconstruct_pair(K, K, points1, points2, card1, card2, 20.0)["report"]
    assert not report["acceptable"]


def test_a_block_of_known_height_is_measured_from_the_surrounding_plane():
    points1, points2, card1, card2 = views(block_mm=6.0)
    centre = K @ (15, 0, 194)
    x, y = centre[:2] / centre[2]
    region = (x - 70, y - 70, x + 70, y + 70)
    report = reconstruct_pair(K, K, points1, points2, card1, card2, 20.0, region)["report"]
    assert report["region"]["medianHeightMm"] == pytest.approx(6.0, abs=0.4)
    assert report["poseDisagreementDeg"] < 3


def test_scrambled_correspondences_are_not_accepted():
    points1, points2, card1, card2 = views()
    mixed = points2.copy()
    order = np.random.default_rng(5).permutation(len(mixed))
    mixed[: int(len(mixed) * 0.85)] = points2[order][: int(len(mixed) * 0.85)]
    report = reconstruct_pair(K, K, points1, mixed, card1, card2, 20.0)["report"]
    assert not report["acceptable"]


def test_the_same_view_twice_is_refused_with_a_reason():
    points1, _, card1, _ = views()
    with pytest.raises(ValueError):
        reconstruct_pair(K, K, points1, points1, card1, card1, 20.0)


def test_a_perfectly_flat_scene_gets_the_right_one_of_its_two_poses():
    points1, points2, card1, card2 = views(flat=True)
    report = reconstruct_pair(K, K, points1, points2, card1, card2, 20.0)["report"]
    assert report["acceptable"], report["problems"]
    assert report["cardMaxError"] < 0.02
    # Extending the plane of a 20 mm card across the patch tilts it: about 0.7 mm of false height.
    assert abs(report["heightFromCardPlaneMm"]["95"]) < 1.0
