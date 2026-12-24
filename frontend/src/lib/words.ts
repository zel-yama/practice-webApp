export const MAX_CUSTOM_CATEGORIES = 5;
export const MAX_WORDS_PER_USER = 200;
export const MAX_CATEGORY_NAME_LENGTH = 40;
export const MAX_WORD_LENGTH = 60;
export const MAX_MEANING_LENGTH = 300;
export const MAX_EXAMPLE_LENGTH = 400;
export const WORDS_PAGE_SIZE = 9;

export type WordCategory = {
  id: number;
  name: string;
  is_fixed: boolean;
  word_count: number;
  created_at: string;
};

export type WordCategoryListResponse = {
  categories: WordCategory[];
  fixed_count: number;
  custom_count: number;
  max_custom_categories: number;
  total_words: number;
  max_words: number;
};

export type WordCategoryDeleteResponse = {
  deleted_id: number;
  moved_words_count: number;
  fallback_category_name: string;
};

export type SavedWord = {
  id: number;
  word: string;
  meaning: string;
  example: string;
  category_id: number;
  category_name: string;
  category_is_fixed: boolean;
  mastery_level?: "new" | "learning" | "mastered";
  times_correct?: number;
  times_wrong?: number;
  created_at: string;
  updated_at: string;
};

export type SavedWordListResponse = {
  items: SavedWord[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  total_user_words: number;
  max_words: number;
};

export type SavedWordDeleteResponse = {
  deleted_id: number;
};

export type WordFormValues = {
  word: string;
  meaning: string;
  example: string;
  categoryId: string;
};

export type WordFormErrors = {
  word?: string;
  meaning?: string;
  example?: string;
  categoryId?: string;
};

const LETTER_REGEX = /[A-Za-z]/;

export function normalizeSpaces(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function validateCategoryName(
  rawName: string,
  existingCategories: WordCategory[],
  excludeCategoryId?: number
): string | null {
  const cleaned = normalizeSpaces(rawName);
  if (cleaned.length < 2) {
    return "Category name must be at least 2 characters.";
  }
  if (cleaned.length > MAX_CATEGORY_NAME_LENGTH) {
    return `Category name must be ${MAX_CATEGORY_NAME_LENGTH} characters or fewer.`;
  }
  if (!LETTER_REGEX.test(cleaned)) {
    return "Category name must include at least one letter.";
  }

  const lower = cleaned.toLowerCase();
  const duplicate = existingCategories.some(
    (cat) => cat.id !== excludeCategoryId && cat.name.toLowerCase() === lower
  );
  if (duplicate) {
    return "A category with this name already exists.";
  }

  return null;
}

export function validateWordForm(values: WordFormValues): WordFormErrors {
  const errors: WordFormErrors = {};

  const word = normalizeSpaces(values.word);
  if (!word) {
    errors.word = "Please enter a word or short phrase.";
  } else if (word.length > MAX_WORD_LENGTH) {
    errors.word = `Word must be ${MAX_WORD_LENGTH} characters or fewer.`;
  } else if (!LETTER_REGEX.test(word)) {
    errors.word = "Word must include at least one letter.";
  }

  const meaning = normalizeSpaces(values.meaning);
  if (meaning.length < 2) {
    errors.meaning = "Meaning must be at least 2 characters.";
  } else if (meaning.length > MAX_MEANING_LENGTH) {
    errors.meaning = `Meaning must be ${MAX_MEANING_LENGTH} characters or fewer.`;
  }

  const example = normalizeSpaces(values.example);
  if (example.length < 3) {
    errors.example = "Example sentence must be at least 3 characters.";
  } else if (example.length > MAX_EXAMPLE_LENGTH) {
    errors.example = `Example sentence must be ${MAX_EXAMPLE_LENGTH} characters or fewer.`;
  }

  const parsedCategoryId = Number(values.categoryId);
  if (!values.categoryId || !Number.isInteger(parsedCategoryId) || parsedCategoryId < 1) {
    errors.categoryId = "Please choose a category.";
  }

  return errors;
}

export function formatWordDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Recently";
  }
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
