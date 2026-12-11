"""WAV bytes to the 16 kHz mono float array the model expects. Nothing touches disk here."""

import io

import numpy as np
import soundfile as sf
import soxr

from .errors import ServiceError

SAMPLE_RATE = 16_000
SILENCE_PEAK = 1e-4


def decode_wav(data: bytes, max_seconds: float) -> np.ndarray:
    if not data:
        raise ServiceError(422, "empty_audio", "The uploaded file is empty.")
    if data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        raise ServiceError(415, "unsupported_format", "Only WAV (RIFF) audio is supported.")
    try:
        with sf.SoundFile(io.BytesIO(data)) as wav:
            rate = wav.samplerate
            if not 8_000 <= rate <= 192_000:
                raise ServiceError(400, "invalid_audio", "Sample rate must be 8 kHz to 192 kHz.")
            # Checked from the header, before the samples are decoded into memory.
            if wav.frames > max_seconds * rate:
                raise ServiceError(413, "audio_too_long", f"Audio is longer than {max_seconds:.0f} seconds.")
            samples = wav.read(dtype="float32", always_2d=True)
    except ServiceError:
        raise
    except Exception as error:
        raise ServiceError(400, "invalid_audio", "The WAV file could not be decoded.") from error

    mono = samples.mean(axis=1)
    if mono.size == 0 or not np.isfinite(mono).all():
        raise ServiceError(422, "empty_audio", "The file holds no usable audio.")
    # A model given silence tends to invent words.
    if np.abs(mono).max() < SILENCE_PEAK:
        raise ServiceError(422, "empty_audio", "The audio is silent.")
    if rate != SAMPLE_RATE:
        mono = soxr.resample(mono, rate, SAMPLE_RATE)
    return mono.astype(np.float32)
