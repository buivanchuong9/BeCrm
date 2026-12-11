"""Configuration, read once from the environment."""

import os
from dataclasses import dataclass

MODEL_ID = "Qwen/Qwen3-ASR-1.7B"
MODEL_REVISION = "7278e1e70fe206f11671096ffdd38061171dd6e5"
MODEL_NAME = "Qwen3-ASR-1.7B"


@dataclass(frozen=True)
class Settings:
    api_token: str
    model_path: str = "/models/Qwen3-ASR-1.7B"
    device: str = "cpu"  # "cpu" or "cuda"; never switched silently
    language: str = "Vietnamese"
    max_upload_bytes: int = 25 * 1024 * 1024
    max_audio_seconds: float = 300.0
    request_timeout_seconds: float = 120.0
    max_queued_requests: int = 4
    max_new_tokens: int = 1024
    gpu_memory_fraction: float = 0.0  # 0 = no cap

    def __post_init__(self) -> None:
        if len(self.api_token) < 32:
            raise ValueError("API_TOKEN must be set and at least 32 characters long")
        if self.device not in ("cpu", "cuda"):
            raise ValueError("DEVICE must be 'cpu' or 'cuda'")

    @classmethod
    def from_env(cls) -> "Settings":
        env = os.environ
        d = cls.__dataclass_fields__
        return cls(
            api_token=env.get("API_TOKEN", ""),
            model_path=env.get("MODEL_PATH", d["model_path"].default),
            device=env.get("DEVICE", d["device"].default),
            language=env.get("ASR_LANGUAGE", d["language"].default),
            max_upload_bytes=int(env.get("MAX_UPLOAD_BYTES", d["max_upload_bytes"].default)),
            max_audio_seconds=float(env.get("MAX_AUDIO_SECONDS", d["max_audio_seconds"].default)),
            request_timeout_seconds=float(env.get("REQUEST_TIMEOUT_SECONDS", d["request_timeout_seconds"].default)),
            max_queued_requests=int(env.get("MAX_QUEUED_REQUESTS", d["max_queued_requests"].default)),
            max_new_tokens=int(env.get("MAX_NEW_TOKENS", d["max_new_tokens"].default)),
            gpu_memory_fraction=float(env.get("GPU_MEMORY_FRACTION", d["gpu_memory_fraction"].default)),
        )
