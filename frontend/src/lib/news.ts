export type EnglishLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export const CEFR_LEVELS: EnglishLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export const CEFR_SHORT_DESCRIPTIONS: Record<EnglishLevel, string> = {
  A1: "Beginner",
  A2: "Elementary",
  B1: "Intermediate",
  B2: "Upper-Int.",
  C1: "Advanced",
  C2: "Proficiency",
};

export type NewsArticle = {
  id: string;
  title: string;
  summary: string;
  content: string;
  topic: string;
  source: string;
  url: string;
  image_url: string | null;
  published_at: string | null;
  reading_time_minutes: number;
};

export type NewsFeedResponse = {
  topic: string;
  interests: string[];
  english_level: string;
  articles: NewsArticle[];
  cached: boolean;
};

export type AdaptedVocabularyItem = {
  word: string;
  meaning: string;
  example: string;
};

export type AdaptedNewsArticle = {
  article_id: string;
  target_level: EnglishLevel;
  level_label: string;
  adapted_title: string;
  adapted_summary: string;
  adapted_paragraphs: string[];
  key_vocabulary: AdaptedVocabularyItem[];
  reading_time_minutes: number;
  ai_source: string;
  ai_model: string;
  cached: boolean;
};

export function normalizeEnglishLevel(rawLevel: string | undefined): EnglishLevel {
  const upper = (rawLevel ?? "").toUpperCase();
  if (CEFR_LEVELS.includes(upper as EnglishLevel)) {
    return upper as EnglishLevel;
  }
  return "B1";
}

export function formatPublishedDate(value: string | null): string {
  if (!value) {
    return "Recent";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Recent";
  }
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatAdapterSourceLabel(aiSource: string): string {
  if (aiSource === "gemini") return "Gemini AI";
  if (aiSource === "groq") return "Groq AI";
  if (aiSource === "openrouter") return "OpenRouter AI";
  return "Local Adapter";
}

export function splitIntoParagraphs(text: string): string[] {
  const cleaned = text.trim();
  if (!cleaned) {
    return [];
  }

  // If the text already has line breaks, split directly into paragraphs.
  if (cleaned.includes("\n")) {
    return cleaned
      .split(/\n+/)
      .map((part) => part.trim())
      .filter(Boolean);
  }

  // Guardian `bodyText` is often one long string; group every 3 sentences for comfortable reading.
  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  const paragraphs: string[] = [];
  for (let i = 0; i < sentences.length; i += 3) {
    paragraphs.push(sentences.slice(i, i + 3).join(" "));
  }
  return paragraphs;
}
