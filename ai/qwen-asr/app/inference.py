"""The model: loaded once, in the background, and used by one request at a time."""

import asyncio
import logging
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from .audio import SAMPLE_RATE
from .config import Settings
from .errors import ServiceError

log = logging.getLogger("asr")


class Engine:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.state = "loading"  # loading | ready | failed
        self.error: str | None = None
        self.load_seconds: float | None = None
        self._model = None
        self._pending = 0
        # One worker: inference is serialised, and a timed-out call that is still
        # running keeps the next one waiting instead of running beside it.
        self._worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="asr")

    def start(self) -> None:
        threading.Thread(target=self.load, name="model-load", daemon=True).start()

    def load(self) -> None:
        started = time.perf_counter()
        try:
            self._model = self._create()
            self.load_seconds = round(time.perf_counter() - started, 2)
            self.state = "ready"
            log.info("model ready device=%s load_seconds=%s", self.settings.device, self.load_seconds)
        except Exception as error:
            self.state = "failed"
            self.error = f"{type(error).__name__}: {error}"[:300]
            log.exception("model failed to load")

    def _create(self):
        import torch
        from qwen_asr import Qwen3ASRModel

        s = self.settings
        if s.device == "cuda":
            if not torch.cuda.is_available():
                raise RuntimeError("DEVICE=cuda but no usable GPU was found")
            if s.gpu_memory_fraction > 0:
                torch.cuda.set_per_process_memory_fraction(s.gpu_memory_fraction)
        if not os.path.isdir(s.model_path):
            raise FileNotFoundError(f"model directory not found: {s.model_path}")
        return Qwen3ASRModel.from_pretrained(
            s.model_path,
            dtype=torch.bfloat16,
            device_map="cuda:0" if s.device == "cuda" else "cpu",
            local_files_only=True,
            max_inference_batch_size=1,
            max_new_tokens=s.max_new_tokens,
        )

    def gpu(self) -> dict:
        import torch

        if not torch.cuda.is_available():
            return {"available": False, "configured_device": self.settings.device}
        free, total = torch.cuda.mem_get_info()
        return {
            "available": True,
            "configured_device": self.settings.device,
            "name": torch.cuda.get_device_name(0),
            "memory_total_mb": total // 2**20,
            "memory_free_mb": free // 2**20,
            "memory_used_by_service_mb": torch.cuda.memory_reserved() // 2**20,
        }

    def _run(self, audio: np.ndarray) -> str:
        results = self._model.transcribe(audio=(audio, SAMPLE_RATE), language=self.settings.language)
        return results[0].text.strip()

    async def transcribe(self, audio: np.ndarray) -> str:
        if self.state != "ready":
            raise ServiceError(503, f"model_{self.state}", "The model is not ready.")
        if self._pending >= self.settings.max_queued_requests:
            raise ServiceError(503, "busy", "Too many requests are waiting. Try again shortly.")
        self._pending += 1
        loop = asyncio.get_running_loop()
        job = self._worker.submit(self._run, audio)
        # Counted down when the work really ends, not when the caller stops waiting.

        def release(_) -> None:
            # The service may be shutting down while a timed-out job is still running.
            if not loop.is_closed():
                loop.call_soon_threadsafe(self._finished)

        job.add_done_callback(release)
        try:
            # On timeout a job still queued is cancelled; one already running cannot be.
            return await asyncio.wait_for(asyncio.wrap_future(job), self.settings.request_timeout_seconds)
        except asyncio.TimeoutError as error:
            raise ServiceError(504, "inference_timeout", "Transcription took too long.") from error
        except ServiceError:
            raise
        except Exception as error:
            log.error("inference failed: %s", type(error).__name__)
            if type(error).__name__ == "OutOfMemoryError":
                raise ServiceError(503, "gpu_out_of_memory", "Not enough GPU memory.") from error
            raise ServiceError(500, "inference_failed", "Transcription failed.") from error

    def _finished(self) -> None:
        self._pending -= 1
