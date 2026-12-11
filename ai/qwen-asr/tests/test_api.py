"""Contract tests with a stand-in model: fast, and no weights needed."""

import io
import time

import numpy as np
import pytest
import soundfile as sf
from fastapi.testclient import TestClient

from app.config import Settings
from app.inference import Engine
from app.main import create_app

TOKEN = "t" * 40
AUTH = {"Authorization": f"Bearer {TOKEN}"}
URL = "/v1/audio/transcriptions"


class FakeEngine(Engine):
    def __init__(self, settings, delay=0.0, broken=False):
        super().__init__(settings)
        self.delay, self.broken = delay, broken

    def start(self):
        self.load()

    def _create(self):
        if self.broken:
            raise RuntimeError("DEVICE=cuda but no usable GPU was found")
        return object()

    def _run(self, audio):
        time.sleep(self.delay)
        return "xin chào"


def wav(seconds=1.0, rate=44_100, level=0.3, channels=2):
    t = np.arange(int(seconds * rate)) / rate
    tone = (level * np.sin(2 * np.pi * 220 * t)).astype("float32")
    out = io.BytesIO()
    sf.write(out, np.stack([tone] * channels, axis=1), rate, format="WAV", subtype="PCM_16")
    return out.getvalue()


def client(delay=0.0, broken=False, **overrides):
    settings = Settings(api_token=TOKEN, **overrides)
    return TestClient(create_app(settings, FakeEngine(settings, delay, broken)))


def post(c, data, headers=AUTH):
    return c.post(URL, headers=headers, files={"file": ("a.wav", data, "audio/wav")})


def test_health_is_open_and_the_rest_needs_the_token():
    with client() as c:
        assert c.get("/health").status_code == 200
        assert c.get("/health/model").status_code == 401
        assert post(c, wav(), headers={}).status_code == 401
        assert post(c, wav(), headers={"Authorization": "Bearer wrong"}).status_code == 401
        assert c.get("/health/model", headers=AUTH).json()["status"] == "ready"
        assert "available" in c.get("/health/gpu", headers=AUTH).json()


def test_valid_wav_is_transcribed_repeatedly():
    with client() as c:
        for _ in range(5):
            body = post(c, wav(2.0)).json()
            assert body["success"] and body["text"] == "xin chào"
            assert body["audio_duration_ms"] == pytest.approx(2000, abs=5)


@pytest.mark.parametrize(
    "data,status,code",
    [
        (b"", 422, "empty_audio"),
        (b"ID3 not a wav file", 415, "unsupported_format"),
        (b"RIFF\x00\x00\x00\x00WAVEgarbage", 400, "invalid_audio"),
        (wav(level=0.0), 422, "empty_audio"),
        (wav(seconds=0), 422, "empty_audio"),
        (wav(seconds=11), 413, "audio_too_long"),
    ],
)
def test_bad_audio_is_refused(data, status, code):
    with client(max_audio_seconds=10) as c:
        response = post(c, data)
        assert (response.status_code, response.json()["error"]) == (status, code)


def test_oversized_upload_is_refused():
    with client(max_upload_bytes=1000) as c:
        assert post(c, wav(2.0)).status_code == 413


def test_model_that_failed_to_load_is_reported():
    with client(broken=True) as c:
        assert c.get("/health").status_code == 200
        assert c.get("/health/model", headers=AUTH).status_code == 503
        assert post(c, wav()).json()["error"] == "model_failed"


def test_slow_inference_times_out_and_the_service_recovers():
    with client(delay=0.4, request_timeout_seconds=0.1) as c:
        assert post(c, wav()).status_code == 504
        time.sleep(0.6)
        assert post(c, wav()).status_code == 504


def test_weak_or_missing_token_stops_startup():
    with pytest.raises(ValueError):
        Settings(api_token="short")
