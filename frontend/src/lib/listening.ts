export type AccentFilter = "all" | "us" | "uk" | "au";

export type PronunciationAudio = {
  accent: string;
  audio_url: string;
};

export type PronunciationInfo = {
  word: string;
  phonetic: string | null;
  audio_url: string | null;
  audios: PronunciationAudio[];
  part_of_speech: string | null;
  definition: string | null;
  source: string;
};

export type ListeningClip = {
  segment_id: number;
  youtube_id: string;
  video_title: string;
  channel_name: string;
  accent: string;
  start_seconds: number;
  exact_start_seconds: number;
  duration_seconds: number;
  text: string;
  context_before: string | null;
  context_after: string | null;
};

export type ListeningSearchResponse = {
  query: string;
  accent: AccentFilter;
  pronunciation: PronunciationInfo;
  clips: ListeningClip[];
  total_clips: number;
  indexed_video_count: number;
};

export const ACCENT_OPTIONS: { value: AccentFilter; label: string }[] = [
  { value: "all", label: "All Accents" },
  { value: "us", label: "US" },
  { value: "uk", label: "UK" },
  { value: "au", label: "AU" },
];

export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function formatAccentLabel(accent: string): string {
  const lower = accent.toLowerCase();
  if (lower === "us") return "US";
  if (lower === "uk") return "UK";
  if (lower === "au") return "AU";
  return "English";
}
