"""HTTP surface. Neither audio nor transcripts are logged or kept."""

import hmac
import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .audio import SAMPLE_RATE, decode_wav
from .config import MODEL_ID, MODEL_NAME, MODEL_REVISION, Settings
from .errors import ServiceError
from .inference import Engine
from .schemas import Failure, Transcription

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("asr")

MULTIPART_OVERHEAD = 64 * 1024


def failure(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(Failure(error=code, message=message).model_dump(), status_code=status)


def create_app(settings: Settings | None = None, engine: Engine | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    engine = engine or Engine(settings)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        engine.start()
        yield

    app = FastAPI(title="Qwen ASR", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        # Here, not in a route dependency: FastAPI reads an upload before running those,
        # and a stranger's body should never be read at all.
        if request.url.path != "/health":
            given = request.headers.get("authorization", "")
            if not hmac.compare_digest(given.encode(), f"Bearer {settings.api_token}".encode()):
                return failure(401, "unauthorized", "A valid service token is required.")
        if request.method == "POST":
            length = request.headers.get("content-length", "")
            if not length.isdigit():
                return failure(411, "length_required", "Content-Length is required.")
            if int(length) > settings.max_upload_bytes + MULTIPART_OVERHEAD:
                return failure(413, "file_too_large", "The upload is larger than allowed.")
        return await call_next(request)

    @app.exception_handler(ServiceError)
    async def on_service_error(_: Request, error: ServiceError):
        return failure(error.status, error.code, error.message)

    @app.exception_handler(RequestValidationError)
    async def on_bad_request(_: Request, __: RequestValidationError):
        return failure(400, "invalid_request", "Send the audio as multipart field 'file'.")

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    @app.get("/health/model")
    async def health_model():
        body = {
            "status": engine.state,
            "model": MODEL_ID,
            "revision": MODEL_REVISION,
            "device": settings.device,
            "load_seconds": engine.load_seconds,
            "error": engine.error,
        }
        return JSONResponse(body, status_code=200 if engine.state == "ready" else 503)

    @app.get("/health/gpu")
    async def health_gpu():
        return engine.gpu()

    @app.post("/v1/audio/transcriptions", response_model=Transcription)
    async def transcriptions(file: UploadFile = File(...)):
        started = time.perf_counter()
        data = await file.read(settings.max_upload_bytes + 1)
        if len(data) > settings.max_upload_bytes:
            raise ServiceError(413, "file_too_large", "The upload is larger than allowed.")
        audio = decode_wav(data, settings.max_audio_seconds)
        text = await engine.transcribe(audio)
        elapsed = int((time.perf_counter() - started) * 1000)
        duration = int(audio.size / SAMPLE_RATE * 1000)
        log.info("transcribed audio_ms=%d processing_ms=%d", duration, elapsed)
        return Transcription(model=MODEL_NAME, text=text, audio_duration_ms=duration, processing_time_ms=elapsed)

    return app
