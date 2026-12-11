"""Fetches the official checkpoint at a pinned revision and verifies the weights."""

import hashlib
import sys
from pathlib import Path

from huggingface_hub import snapshot_download

REPO = "Qwen/Qwen3-ASR-1.7B"
REVISION = "7278e1e70fe206f11671096ffdd38061171dd6e5"
# SHA-256 published by Hugging Face for this revision.
WEIGHTS = {
    "model-00001-of-00002.safetensors": "a4cd1f1a04d90b757dc7f7dd26254e69a013b19e80efe590a83c6a3bde8608d6",
    "model-00002-of-00002.safetensors": "6e0b9d9e09e2e0238e7ef3cc8a484ab387e91b90f1900bedf88bc92d7929ccfc",
}


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while block := handle.read(8 * 1024 * 1024):
            digest.update(block)
    return digest.hexdigest()


def main() -> int:
    target = Path(sys.argv[1] if len(sys.argv) > 1 else "/models/Qwen3-ASR-1.7B")
    # Data only: safetensors cannot run code, and no .py or pickle file is accepted.
    snapshot_download(
        REPO,
        revision=REVISION,
        local_dir=target,
        allow_patterns=["*.safetensors", "*.json", "merges.txt", "README.md"],
    )
    for name, expected in WEIGHTS.items():
        actual = sha256(target / name)
        if actual != expected:
            print(f"CHECKSUM MISMATCH {name}: {actual}", file=sys.stderr)
            return 1
        print(f"ok {name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
