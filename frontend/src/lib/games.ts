export type GameType = "match_sprint" | "mini_crossword" | "buffer_wordle";
export type GameWordSource = "buffer" | "random";
export type MasteryLevel = "new" | "learning" | "mastered";
export type CrosswordDirection = "across" | "down";

export type GameSession = {
  id: number;
  game_type: GameType;
  score: number;
  words_practiced: number;
  correct_count: number;
  wrong_count: number;
  duration_seconds: number;
  created_at: string;
};

export type GameUnlockStatus = {
  game_type: GameType;
  title: string;
  subtitle: string;
  unlocked: boolean;
  required_words: number;
  eligible_words: number;
  requirement_note: string;
  best_score: number;
  sessions_played: number;
};

export type GamesOverviewResponse = {
  total_words: number;
  max_words: number;
  new_count: number;
  learning_count: number;
  mastered_count: number;
  total_sessions: number;
  buffer_empty: boolean;
  has_unlocked_buffer_game: boolean;
  recommended_source: GameWordSource;
  random_pool_size: number;
  games: GameUnlockStatus[];
  recent_sessions: GameSession[];
};

export type MatchSprintCard = {
  word_id: number;
  word: string;
  meaning: string;
  example: string;
  category_name: string;
  mastery_level: MasteryLevel;
};

export type MatchSprintRoundResponse = {
  source: GameWordSource;
  cards: MatchSprintCard[];
  time_limit_seconds: number;
};

export type CrosswordPlacedWord = {
  number: number;
  direction: CrosswordDirection;
  word_id: number;
  answer: string;
  row: number;
  col: number;
  length: number;
  meaning: string;
  blanked_example: string;
  category_name: string;
};

export type CrosswordPuzzleResponse = {
  source: GameWordSource;
  rows: number;
  cols: number;
  words: CrosswordPlacedWord[];
  letter_bank: string[];
};

export type WordlePuzzleResponse = {
  source: GameWordSource;
  word_id: number;
  answer: string;
  length: number;
  meaning: string;
  blanked_example: string;
  category_name: string;
  mastery_level: MasteryLevel;
  audio_url: string;
};

export type WordOutcomeItem = {
  word_id: number;
  correct: boolean;
};

export type GameResultPayload = {
  game_type: GameType;
  source: GameWordSource;
  score: number;
  duration_seconds: number;
  outcomes: WordOutcomeItem[];
};

export type GameResultResponse = {
  session: GameSession;
  newly_mastered_words: string[];
  new_count: number;
  learning_count: number;
  mastered_count: number;
};

export type WordleTileState = "correct" | "present" | "absent" | "empty";

export function formatGameTypeLabel(gameType: GameType): string {
  if (gameType === "match_sprint") return "Match Sprint";
  if (gameType === "mini_crossword") return "Mini Crossword";
  return "Wordle";
}

export function formatWordSourceLabel(source: GameWordSource): string {
  return source === "buffer" ? "My Word Buffer" : "Random Words";
}

export function formatSessionDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Just now";
  }
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Standard Wordle duplicate-safe evaluation (exact matches consume letter counts first).
export function evaluateWordleGuess(
  guess: string,
  answer: string
): WordleTileState[] {
  const result: WordleTileState[] = Array.from(
    { length: answer.length },
    () => "absent"
  );
  const remaining: Record<string, number> = {};

  for (let i = 0; i < answer.length; i += 1) {
    const ansChar = answer[i];
    if (guess[i] === ansChar) {
      result[i] = "correct";
    } else {
      remaining[ansChar] = (remaining[ansChar] ?? 0) + 1;
    }
  }

  for (let i = 0; i < answer.length; i += 1) {
    if (result[i] === "correct") continue;
    const ch = guess[i];
    if ((remaining[ch] ?? 0) > 0) {
      result[i] = "present";
      remaining[ch] -= 1;
    }
  }

  return result;
}
