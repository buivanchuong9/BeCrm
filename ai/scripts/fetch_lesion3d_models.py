#!/usr/bin/env python3
"""Downloads the two pretrained models used by the lesion 2.5D pipeline.

Both are pinned to a reviewed revision, taken from their official Hugging Face
repositories, and are Apache-2.0 for code and weights. Do not switch Depth
Anything to the Base/Large checkpoints: those are CC-BY-NC-4.0.

    python scripts/fetch_lesion3d_models.py            # into ai/model/lesion3d
"""
from __future__ import annotations

import argparse
from pathlib import Path

from huggingface_hub import snapshot_download

MODELS = {
    "sam2.1-hiera-small": ("facebook/sam2.1-hiera-small", "ee5bba1d82bb8749febdf90f45e84b687142ba03"),
    "depth-anything-v2-small": (
        "depth-anything/Depth-Anything-V2-Small-hf",
        "5426e4f0f36572d16453bbda7a8389317b1bef99",
    ),
}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--target", type=Path, default=Path(__file__).resolve().parents[1] / "model" / "lesion3d"
    )
    target = parser.parse_args().target
    for folder, (repo, revision) in MODELS.items():
        snapshot_download(
            repo,
            revision=revision,
            local_dir=target / folder,
            allow_patterns=["*.json", "model.safetensors"],
        )
        print(f"{repo}@{revision[:8]} -> {target / folder}")


if __name__ == "__main__":
    main()
