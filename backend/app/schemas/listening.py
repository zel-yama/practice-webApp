from typing import Literal

from pydantic import BaseModel

AccentFilter = Literal["all", "us", "uk", "au"]


class PronunciationAudio(BaseModel):
    accent: str
    audio_url: str


class PronunciationInfo(BaseModel):
    word: str
    phonetic: str | None = None
    audio_url: str | None = None
    audios: list[PronunciationAudio] = []
    part_of_speech: str | None = None
    definition: str | None = None
    source: str = "fallback"


class ListeningClip(BaseModel):
    segment_id: int
    youtube_id: str
    video_title: str
    channel_name: str
    accent: str
    start_seconds: float
    exact_start_seconds: float
    duration_seconds: float
    text: str
    context_before: str | None = None
    context_after: str | None = None


class ListeningSearchResponse(BaseModel):
    query: str
    accent: AccentFilter
    pronunciation: PronunciationInfo
    clips: list[ListeningClip]
    total_clips: int
    indexed_video_count: int
