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


class ListeningSearchResponse(BaseModel):
    query: str
    accent: AccentFilter
    pronunciation: PronunciationInfo
    youglish_url: str
