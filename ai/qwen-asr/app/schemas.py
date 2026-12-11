from pydantic import BaseModel


class Transcription(BaseModel):
    success: bool = True
    model: str
    text: str
    audio_duration_ms: int
    processing_time_ms: int


class Failure(BaseModel):
    success: bool = False
    error: str
    message: str
