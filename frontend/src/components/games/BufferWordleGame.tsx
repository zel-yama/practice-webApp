"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_URL, apiFetch } from "@/lib/api";
import {
  evaluateWordleGuess,
  formatWordSourceLabel,
  type GameResultPayload,
  type GameResultResponse,
  type GameWordSource,
  type WordlePuzzleResponse,
  type WordleTileState,
} from "@/lib/games";

const MAX_ATTEMPTS = 6;
const KEYBOARD_ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "⌫"],
];

type BufferWordleGameProps = {
  token: string;
  source: GameWordSource;
  onBack: () => void;
  onSwitchToRandom: () => void;
  onRecordResult: (
    payload: GameResultPayload
  ) => Promise<GameResultResponse | null>;
};

export function BufferWordleGame({
  token,
  source,
  onBack,
  onSwitchToRandom,
  onRecordResult,
}: BufferWordleGameProps) {
  const [puzzle, setPuzzle] = useState<WordlePuzzleResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [guesses, setGuesses] = useState<string[]>([]);
  const [currentGuess, setCurrentGuess] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [gameState, setGameState] = useState<"playing" | "won" | "lost">(
    "playing"
  );
  const [showMeaningClue, setShowMeaningClue] = useState(true);
  const [showExampleClue, setShowExampleClue] = useState(false);
  const [savedSummary, setSavedSummary] = useState<GameResultResponse | null>(
    null
  );

  const [puzzleNonce, setPuzzleNonce] = useState(0);
  const startedAtRef = useRef<number>(0);
  const lastWordIdRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchPuzzle() {
      try {
        const params = new URLSearchParams({ source });
        if (lastWordIdRef.current) {
          params.set("exclude_word_id", String(lastWordIdRef.current));
        }
        const data = await apiFetch<WordlePuzzleResponse>(
          `/api/games/wordle?${params.toString()}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (cancelled) return;
        startedAtRef.current = Date.now();
        setPuzzle(data);
        setError(null);
        lastWordIdRef.current = data.word_id;
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load My Buffer Wordle right now."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void fetchPuzzle();

    return () => {
      cancelled = true;
    };
  }, [token, source, puzzleNonce]);

  function handleNextWord() {
    setIsLoading(true);
    setError(null);
    setGuesses([]);
    setCurrentGuess("");
    setStatusMessage(null);
    setGameState("playing");
    setShowMeaningClue(true);
    setShowExampleClue(false);
    setSavedSummary(null);
    setPuzzleNonce((prev) => prev + 1);
  }

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      if (audioObjectUrlRef.current) {
        URL.revokeObjectURL(audioObjectUrlRef.current);
        audioObjectUrlRef.current = null;
      }
    };
  }, []);

  const evaluatedRows = useMemo(() => {
    if (!puzzle) return [];
    return guesses.map((guess) => ({
      guess,
      states: evaluateWordleGuess(guess, puzzle.answer),
    }));
  }, [guesses, puzzle]);

  // Track the strongest feedback state per letter for the on-screen keyboard.
  const keyboardStates = useMemo(() => {
    const rank: Record<WordleTileState, number> = {
      empty: 0,
      absent: 1,
      present: 2,
      correct: 3,
    };
    const map: Record<string, WordleTileState> = {};

    for (const row of evaluatedRows) {
      row.guess.split("").forEach((ch, idx) => {
        const nextState = row.states[idx];
        const prevState = map[ch] ?? "empty";
        if (rank[nextState] > rank[prevState]) {
          map[ch] = nextState;
        }
      });
    }
    return map;
  }, [evaluatedRows]);

  const finishGame = useCallback(
    async (won: boolean, attemptsUsed: number) => {
      if (!puzzle) return;
      setGameState(won ? "won" : "lost");
      const score = won
        ? Math.max(20, (MAX_ATTEMPTS - attemptsUsed + 1) * 20 - (showExampleClue ? 5 : 0))
        : 0;
      const durationSeconds = Math.max(
        1,
        Math.round((Date.now() - startedAtRef.current) / 1000)
      );

      const saved = await onRecordResult({
        game_type: "buffer_wordle",
        source,
        score,
        duration_seconds: durationSeconds,
        outcomes: [{ word_id: puzzle.word_id, correct: won }],
      });
      if (saved) {
        setSavedSummary(saved);
      }
    },
    [puzzle, showExampleClue, onRecordResult, source]
  );

  const handleKeyPress = useCallback(
    (key: string) => {
      if (!puzzle || gameState !== "playing") return;
      setStatusMessage(null);

      if (key === "⌫" || key === "Backspace") {
        setCurrentGuess((prev) => prev.slice(0, -1));
        return;
      }

      if (key === "ENTER" || key === "Enter") {
        if (currentGuess.length < puzzle.length) {
          setStatusMessage(`Enter all ${puzzle.length} letters first.`);
          return;
        }

        const nextGuesses = [...guesses, currentGuess];
        setGuesses(nextGuesses);
        setCurrentGuess("");

        if (currentGuess === puzzle.answer) {
          void finishGame(true, nextGuesses.length);
        } else if (nextGuesses.length >= MAX_ATTEMPTS) {
          void finishGame(false, nextGuesses.length);
        }
        return;
      }

      const upper = key.toUpperCase();
      if (/^[A-Z]$/.test(upper) && currentGuess.length < puzzle.length) {
        setCurrentGuess((prev) => prev + upper);
      }
    },
    [puzzle, gameState, currentGuess, guesses, finishGame]
  );

  useEffect(() => {
    if (!puzzle || gameState !== "playing") return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (
        event.key === "Enter" ||
        event.key === "Backspace" ||
        /^[a-zA-Z]$/.test(event.key)
      ) {
        event.preventDefault();
        handleKeyPress(event.key);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [puzzle, gameState, handleKeyPress]);

  async function handlePlayAudioClue() {
    if (!puzzle) return;
    audioRef.current?.pause();
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }

    try {
      const response = await fetch(`${API_URL}${puzzle.audio_url}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        throw new Error("Audio unavailable");
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      audioObjectUrlRef.current = objectUrl;
      const audio = new Audio(objectUrl);
      audioRef.current = audio;
      await audio.play();
    } catch {
      setStatusMessage("Could not play pronunciation audio right now.");
    }
  }

  function tileClass(state: WordleTileState): string {
    if (state === "correct") {
      return "border-emerald-600 bg-emerald-600 text-white";
    }
    if (state === "present") {
      return "border-amber-500 bg-amber-500 text-white";
    }
    if (state === "absent") {
      return "border-line bg-surface-muted text-fg-subtle";
    }
    return "border-line bg-surface text-fg";
  }

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-center shadow-sm">
        <p className="text-sm font-medium text-fg">
          {source === "random"
            ? "Picking a secret random word..."
            : "Picking a secret word from your Word Buffer..."}
        </p>
      </div>
    );
  }

  if (error || !puzzle) {
    return (
      <div className="space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <p className="text-sm font-medium text-fg">
          {error ?? "Could not load Wordle right now."}
        </p>
        <div className="flex flex-wrap gap-2">
          {source === "buffer" && (
            <button
              type="button"
              onClick={onSwitchToRandom}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg hover:bg-accent-hover"
            >
              Just Play with Random Words
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg border border-line bg-surface-subtle px-4 py-2 text-xs font-medium text-fg hover:border-line-hover"
          >
            ← Back to Word Games
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-7">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg border border-line bg-surface-subtle px-3 py-1.5 text-xs font-medium text-fg transition hover:border-line-hover"
          >
            ← Games
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-fg">
                {source === "random" ? "Random Wordle" : "My Buffer Wordle"}
              </h2>
              <span className="rounded-full border border-line bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-fg-secondary">
                {formatWordSourceLabel(source)}
              </span>
            </div>
            <p className="text-xs text-fg-muted">
              {source === "random"
                ? `Guess the ${puzzle.length}-letter random word in ${MAX_ATTEMPTS} tries`
                : `Guess your ${puzzle.length}-letter saved word in ${MAX_ATTEMPTS} tries`}{" "}
              • Category: {puzzle.category_name}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMeaningClue((prev) => !prev)}
            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary hover:border-line-hover hover:text-fg"
          >
            {showMeaningClue ? "Hide Meaning" : "Show Meaning"}
          </button>
          <button
            type="button"
            onClick={() => setShowExampleClue((prev) => !prev)}
            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary hover:border-line-hover hover:text-fg"
          >
            {showExampleClue ? "Hide Example" : "Example Clue"}
          </button>
          <button
            type="button"
            onClick={() => void handlePlayAudioClue()}
            className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:bg-accent-hover"
          >
            ▶ Hear Word
          </button>
        </div>
      </div>

      {/* Clue Box */}
      {(showMeaningClue || showExampleClue) && (
        <div className="mt-4 space-y-1.5 rounded-xl border border-line-subtle bg-surface-subtle p-4 text-xs">
          {showMeaningClue && (
            <p className="text-fg">
              <span className="font-semibold text-fg-subtle">Meaning: </span>
              {puzzle.meaning}
            </p>
          )}
          {showExampleClue && (
            <p className="italic text-fg-secondary">
              <span className="font-semibold not-italic text-fg-subtle">
                Example:{" "}
              </span>
              &ldquo;{puzzle.blanked_example}&rdquo;
            </p>
          )}
        </div>
      )}

      {statusMessage && (
        <p className="mt-3 text-center text-xs font-medium text-warning-fg">
          {statusMessage}
        </p>
      )}

      {/* Wordle Tile Grid */}
      <div className="mt-5 flex flex-col items-center gap-1.5">
        {Array.from({ length: MAX_ATTEMPTS }).map((_, rowIdx) => {
          const submitted = evaluatedRows[rowIdx];
          const isCurrent = rowIdx === guesses.length && gameState === "playing";
          const letters = submitted
            ? submitted.guess
            : isCurrent
              ? currentGuess
              : "";

          return (
            <div key={rowIdx} className="flex gap-1.5">
              {Array.from({ length: puzzle.length }).map((__, colIdx) => {
                const ch = letters[colIdx] ?? "";
                const state: WordleTileState = submitted
                  ? submitted.states[colIdx]
                  : "empty";

                return (
                  <div
                    key={colIdx}
                    className={`flex h-11 w-10 items-center justify-center rounded-lg border text-base font-bold uppercase sm:h-12 sm:w-11 ${tileClass(
                      state
                    )} ${isCurrent && ch ? "border-line-strong" : ""}`}
                  >
                    {ch}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* End Banner */}
      {gameState !== "playing" ? (
        <div className="mt-6 space-y-3 rounded-xl border border-line bg-surface-subtle p-5 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
            {gameState === "won" ? "Solved!" : "Out of Tries"}
          </p>
          <h3 className="text-xl font-bold text-fg">
            The word was <span className="underline">{puzzle.answer}</span>
          </h3>
          <p className="text-xs text-fg-muted">{puzzle.meaning}</p>
          {source === "random" && (
            <p className="text-xs text-fg-subtle">
              Played in Random Words mode — your Word Buffer mastery was
              untouched.
            </p>
          )}
          {savedSummary && savedSummary.newly_mastered_words.length > 0 && (
            <p className="text-xs text-fg-secondary">
              🎉 Newly mastered:{" "}
              <strong>{savedSummary.newly_mastered_words.join(", ")}</strong>
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={handleNextWord}
              className="rounded-lg bg-accent px-5 py-2 text-xs font-medium text-accent-fg hover:bg-accent-hover"
            >
              Next Word
            </button>
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg border border-line bg-surface px-4 py-2 text-xs font-medium text-fg hover:border-line-hover"
            >
              Back to Word Games
            </button>
          </div>
        </div>
      ) : (
        /* On-Screen QWERTY Keyboard */
        <div className="mt-6 space-y-1.5">
          {KEYBOARD_ROWS.map((row, rowIdx) => (
            <div key={rowIdx} className="flex justify-center gap-1">
              {row.map((key) => {
                const state = keyboardStates[key] ?? "empty";
                const isAction = key === "ENTER" || key === "⌫";

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleKeyPress(key)}
                    className={`h-10 rounded-lg border text-xs font-semibold transition ${
                      isAction ? "px-2.5 sm:px-3.5" : "w-8 sm:w-9"
                    } ${
                      state === "empty"
                        ? "border-line bg-surface-subtle text-fg hover:border-line-hover"
                        : tileClass(state)
                    }`}
                  >
                    {key}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
