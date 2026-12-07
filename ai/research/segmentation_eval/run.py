"""Reproducible check of lesion outlines on public photos (research only).

    cd be/ai && AI_REQUIRE_CUDA=false python -m research.segmentation_eval.run --dir /tmp/eval [--record]

Downloads the photos listed in manifest.json (they are not kept in the repository),
runs the three prompt modes and writes overlays. There are no reference masks, so it
computes no accuracy. It reports:
  * drift: modes whose outline area differs from the recorded run;
  * how many outlines judged unusable carried a doubt warning (or were empty).
After changing the segmentation, look at the overlays, update `usable`, then --record.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import time
import urllib.parse
from pathlib import Path

import cv2
import numpy as np

from app.lesion3d import segmentation
from app.lesion3d.image_io import fit_long_side, load_rgb

HERE = Path(__file__).parent
MODES = ("auto", "click", "box")
DOUBT = ("không thấy mép rõ", "Vùng khoanh rất rộng")
DRIFT = 0.02


def curl(url: str) -> bytes:
    return subprocess.run(["curl", "-sSf", "--max-time", "60", "-A", "research-test-client/1.0", url],
                          check=True, capture_output=True).stdout


def fetch(item: dict, folder: Path) -> bytes:
    path = folder / f"{item['id']}.jpg"
    if not path.exists():
        query = urllib.parse.urlencode({"action": "query", "format": "json", "titles": "File:" + item["commonsTitle"],
                                        "prop": "imageinfo", "iiprop": "url", "iiurlwidth": 1920})
        pages = json.loads(curl("https://commons.wikimedia.org/w/api.php?" + query))["query"]["pages"]
        info = next(iter(pages.values()))["imageinfo"][0]
        path.write_bytes(curl(info.get("thumburl") or info["url"]))
        time.sleep(3)
    payload = path.read_bytes()
    if hashlib.sha256(payload).hexdigest() != item["sha256"]:
        print(f"{item['id']}: file differs from the recorded one, results are not comparable")
    return payload


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dir", type=Path, required=True)
    parser.add_argument("--record", action="store_true", help="store the outline areas as the new baseline")
    args = parser.parse_args()
    args.dir.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((HERE / "manifest.json").read_text())
    totals = {mode: {"usable": 0, "unusable": 0, "flagged": 0, "falseAlarms": 0} for mode in MODES}
    drift = []
    for item in manifest["items"]:
        rgb = load_rgb(fetch(item, args.dir))
        x, y = item["click"]
        prompts = {"auto": None, "click": {"points": [{"x": x, "y": y, "label": 1}]}, "box": {"box": item["box"]}}
        for mode in MODES:
            result = segmentation.segment(rgb, segmentation.parse_prompts(prompts[mode]))
            mask = result["mask"]
            area = round(float(mask.mean()), 4)
            warned = not mask.any() or any(text in warning for warning in result["warnings"] for text in DOUBT)
            usable = item["usable"][mode]
            totals[mode]["usable" if usable else "unusable"] += 1
            totals[mode]["flagged"] += int(warned and not usable)
            totals[mode]["falseAlarms"] += int(warned and usable)
            before = item.get("area", {}).get(mode)
            if before is not None and abs(area - before) > max(0.002, before * DRIFT):
                drift.append(f"{item['id']} {mode}: {before} -> {area}")
            if args.record:
                item.setdefault("area", {})[mode] = area
            view = cv2.cvtColor(fit_long_side(rgb, segmentation.MASK_LONG_SIDE), cv2.COLOR_RGB2BGR).copy()
            contours, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            cv2.drawContours(view, contours, -1, (0, 255, 0), 5)
            cv2.imwrite(str(args.dir / f"{item['id']}-{mode}.png"), view)
    if args.record:
        (HERE / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n")
    print(json.dumps({"segmentation": segmentation.SEGMENTATION_VERSION, "totals": totals, "drift": drift}, indent=2))


if __name__ == "__main__":
    main()
