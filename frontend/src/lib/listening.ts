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

export type ListeningSearchResponse = {
  query: string;
  accent: AccentFilter;
  pronunciation: PronunciationInfo;
  youglish_url: string;
};

export const ACCENT_OPTIONS: { value: AccentFilter; label: string }[] = [
  { value: "all", label: "All Accents" },
  { value: "us", label: "US" },
  { value: "uk", label: "UK" },
  { value: "au", label: "AU" },
];

export function buildYouGlishUrl(word: string, accent: AccentFilter): string {
  const encoded = encodeURIComponent(word.trim());
  const accentSuffix =
    accent === "us"
      ? "/us"
      : accent === "uk"
        ? "/uk"
        : accent === "au"
          ? "/aus"
          : "";
  return `https://youglish.com/pronounce/${encoded}/english${accentSuffix}`;
}

export function formatAccentLabel(accent: string): string {
  const lower = accent.toLowerCase();
  if (lower === "us") return "US";
  if (lower === "uk") return "UK";
  if (lower === "au") return "AU";
  return "English";
}
