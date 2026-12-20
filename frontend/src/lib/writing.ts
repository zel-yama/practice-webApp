export const MAX_NOTE_TITLE_LENGTH = 120;
export const MIN_NOTE_CONTENT_LENGTH = 10;
export const MAX_NOTE_CONTENT_LENGTH = 4000;

export type SyntaxRuleSummary = {
  name: string;
  pattern: string;
  short_tip: string;
};

export type WritingLesson = {
  id: number;
  category: string;
  rule_title: string;
  rule_formula: string;
  original_snippet: string;
  corrected_snippet: string;
  why_wrong: string;
  quick_example: string;
};

export type SuggestedWord = {
  word: string;
  meaning: string;
  example: string;
};

export type WritingFeedback = {
  ai_source: string;
  ai_model: string;
  overall_encouragement: string;
  corrected_text: string;
  natural_version: string;
  syntax_rules: SyntaxRuleSummary[];
  lessons: WritingLesson[];
  suggested_words: SuggestedWord[];
};

export type DailyNote = {
  id: number;
  note_date: string; // YYYY-MM-DD
  title: string;
  content: string;
  word_count: number;
  corrected_text: string | null;
  feedback: WritingFeedback | null;
  created_at: string;
  updated_at: string;
};

export type DailyNoteListResponse = {
  items: DailyNote[];
  total: number;
  streak_days: number;
  reviewed_count: number;
};

export type DailyNoteDeleteResponse = {
  deleted_id: number;
};

export type NoteFormValues = {
  noteDate: string;
  title: string;
  content: string;
};

export type NoteFormErrors = {
  noteDate?: string;
  title?: string;
  content?: string;
};

export type WritingStarterPrompt = {
  id: string;
  label: string;
  suggestedTitle: string;
  starterText: string;
};

export const WRITING_STARTER_PROMPTS: WritingStarterPrompt[] = [
  {
    id: "highlight",
    label: "Highlight of Today",
    suggestedTitle: "The best part of my day",
    starterText:
      "Today I spent most of my time working on my goals. The highlight of my day was ",
  },
  {
    id: "challenge",
    label: "A Small Challenge",
    suggestedTitle: "A problem I solved today",
    starterText:
      "Earlier today I ran into a small challenge when I tried to ",
  },
  {
    id: "learned",
    label: "Something I Learned",
    suggestedTitle: "One new thing I learned",
    starterText:
      "Today I learned something interesting about ",
  },
  {
    id: "evening",
    label: "Quiet Evening Reflection",
    suggestedTitle: "How my day went",
    starterText:
      "My day started slowly, and in the afternoon I decided to ",
  },
];

const LETTER_REGEX = /[A-Za-z]/;

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseIsoDateLocal(isoDate: string): Date | null {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return null;
  }
  const [year, month, day] = parts;
  return new Date(year, month - 1, day);
}

export function formatFullNoteDate(isoDate: string): string {
  const date = parseIsoDateLocal(isoDate);
  if (!date) {
    return isoDate;
  }
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function getCalendarParts(isoDate: string): {
  monthShort: string;
  dayNumber: string;
  weekdayShort: string;
  year: string;
} {
  const date = parseIsoDateLocal(isoDate);
  if (!date) {
    return { monthShort: "DAY", dayNumber: "--", weekdayShort: "", year: "" };
  }
  return {
    monthShort: date
      .toLocaleDateString(undefined, { month: "short" })
      .toUpperCase(),
    dayNumber: String(date.getDate()).padStart(2, "0"),
    weekdayShort: date.toLocaleDateString(undefined, { weekday: "short" }),
    year: String(date.getFullYear()),
  };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function validateNoteForm(values: NoteFormValues): NoteFormErrors {
  const errors: NoteFormErrors = {};

  if (!values.noteDate || !/^\d{4}-\d{2}-\d{2}$/.test(values.noteDate)) {
    errors.noteDate = "Please pick a valid calendar date.";
  }

  const title = values.title.trim().replace(/\s+/g, " ");
  if (title.length < 2) {
    errors.title = "Title must be at least 2 characters.";
  } else if (title.length > MAX_NOTE_TITLE_LENGTH) {
    errors.title = `Title must be ${MAX_NOTE_TITLE_LENGTH} characters or fewer.`;
  } else if (!LETTER_REGEX.test(title)) {
    errors.title = "Title must include at least one letter.";
  }

  const content = values.content.trim();
  if (content.length < MIN_NOTE_CONTENT_LENGTH) {
    errors.content = `Write at least ${MIN_NOTE_CONTENT_LENGTH} characters so AI can review your note.`;
  } else if (content.length > MAX_NOTE_CONTENT_LENGTH) {
    errors.content = `Note must be ${MAX_NOTE_CONTENT_LENGTH} characters or fewer.`;
  } else if (!LETTER_REGEX.test(content)) {
    errors.content = "Write your daily note using English words.";
  }

  return errors;
}

export function formatAiSourceLabel(source: string): string {
  switch (source) {
    case "gemini":
      return "Gemini AI";
    case "groq":
      return "Groq AI";
    case "openrouter":
      return "OpenRouter AI";
    case "local_coach":
      return "Built-in Syntax Coach";
    default:
      return source;
  }
}
