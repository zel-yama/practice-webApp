"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import {
  formatWordSourceLabel,
  type GameResultPayload,
  type GameResultResponse,
  type GameWordSource,
  type MatchSprintCard,
  type MatchSprintRoundResponse,
  shuffleArray,
  type WordOutcomeItem,
} from "@/lib/games";

const VISIBLE_PAIR_COUNT = 5;

type MatchSprintGameProps = {
  token: string;
  source: GameWordSource;
  onBack: () => void;
  onSwitchToRandom: () => void;
  onRecordResult: (
    payload: GameResultPayload
  ) => Promise<GameResultResponse | null>;
};

export function MatchSprintGame({
  token,
  source,
  onBack,
  onSwitchToRandom,
  onRecordResult,
}: MatchSprintGameProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [allCards, setAllCards] = useState<MatchSprintCard[]>([]);
  const [leftSlots, setLeftSlots] = useState<MatchSprintCard[]>([]);
  const [rightSlots, setRightSlots] = useState<MatchSprintCard[]>([]);
  const [nextPoolIndex, setNextPoolIndex] = useState(0);

  const [selectedWordId, setSelectedWordId] = useState<number | null>(null);
  const [selectedMeaningId, setSelectedMeaningId] = useState<number | null>(
    null
  );
  const [wrongFlash, setWrongFlash] = useState<{
    wordId: number;
    meaningId: number;
  } | null>(null);
  const [correctFlashId, setCorrectFlashId] = useState<number | null>(null);

  const [timeLeft, setTimeLeft] = useState(60);
  const [totalTime, setTotalTime] = useState(60);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [savedSummary, setSavedSummary] = useState<GameResultResponse | null>(
    null
  );

  const [roundNonce, setRoundNonce] = useState(0);
  const outcomesRef = useRef<WordOutcomeItem[]>([]);
  const submittedRef = useRef(false);
  const scoreRef = useRef(0);
  const totalTimeRef = useRef(60);
  const timeLeftRef = useRef(60);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  useEffect(() => {
    let cancelled = false;

    async function fetchRound() {
      try {
        const data = await apiFetch<MatchSprintRoundResponse>(
          `/api/games/match-sprint?batch_size=15&source=${source}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );

        if (cancelled) return;

        const initialCount = Math.min(VISIBLE_PAIR_COUNT, data.cards.length);
        const initialBatch = data.cards.slice(0, initialCount);
        setAllCards(data.cards);
        setLeftSlots(shuffleArray(initialBatch));
        setRightSlots(shuffleArray(initialBatch));
        setNextPoolIndex(initialCount % data.cards.length);
        setTimeLeft(data.time_limit_seconds);
        setTotalTime(data.time_limit_seconds);
        totalTimeRef.current = data.time_limit_seconds;
        timeLeftRef.current = data.time_limit_seconds;
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not start Match Sprint right now."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void fetchRound();

    return () => {
      cancelled = true;
    };
  }, [token, source, roundNonce]);

  function handlePlayAgain() {
    setIsLoading(true);
    setError(null);
    setIsFinished(false);
    setSavedSummary(null);
    setSelectedWordId(null);
    setSelectedMeaningId(null);
    setWrongFlash(null);
    setCorrectFlashId(null);
    setScore(0);
    setCombo(0);
    setBestCombo(0);
    setCorrectCount(0);
    setWrongCount(0);
    outcomesRef.current = [];
    submittedRef.current = false;
    setRoundNonce((prev) => prev + 1);
  }

  const finishRound = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setIsFinished(true);

    if (outcomesRef.current.length === 0) {
      return;
    }

    const durationSeconds = Math.max(
      1,
      totalTimeRef.current - timeLeftRef.current
    );
    const saved = await onRecordResult({
      game_type: "match_sprint",
      source,
      score: scoreRef.current,
      duration_seconds: durationSeconds,
      outcomes: outcomesRef.current,
    });
    if (saved) {
      setSavedSummary(saved);
    }
  }, [onRecordResult, source]);

  // Countdown timer during active gameplay.
  useEffect(() => {
    if (isLoading || error || isFinished) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(intervalId);
          void finishRound();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [isLoading, error, isFinished, finishRound]);

  function pickNextReplacementCard(
    currentSlots: MatchSprintCard[],
    matchedWordId: number
  ): { card: MatchSprintCard; nextIdx: number } {
    const activeIds = new Set(
      currentSlots
        .filter((item) => item.word_id !== matchedWordId)
        .map((item) => item.word_id)
    );

    for (let offset = 0; offset < allCards.length; offset += 1) {
      const idx = (nextPoolIndex + offset) % allCards.length;
      const candidate = allCards[idx];
      if (!activeIds.has(candidate.word_id) && candidate.word_id !== matchedWordId) {
        return { card: candidate, nextIdx: (idx + 1) % allCards.length };
      }
    }

    // When the buffer only has 5 total words, recycle the matched card into a fresh shuffled slot.
    const recycled =
      allCards.find((item) => item.word_id === matchedWordId) ?? allCards[0];
    return { card: recycled, nextIdx: (nextPoolIndex + 1) % allCards.length };
  }

  function evaluatePair(wordId: number, meaningId: number) {
    if (wordId === meaningId) {
      const nextCombo = combo + 1;
      const points = 10 + Math.min(nextCombo, 10) * 2;
      setCombo(nextCombo);
      setBestCombo((prev) => Math.max(prev, nextCombo));
      setScore((prev) => prev + points);
      setCorrectCount((prev) => prev + 1);
      setCorrectFlashId(wordId);
      setSelectedWordId(null);
      setSelectedMeaningId(null);
      outcomesRef.current.push({ word_id: wordId, correct: true });

      const { card: replacement, nextIdx } = pickNextReplacementCard(
        leftSlots,
        wordId
      );
      setNextPoolIndex(nextIdx);

      window.setTimeout(() => {
        setCorrectFlashId(null);
        setLeftSlots((prev) => {
          const updated = prev.map((item) =>
            item.word_id === wordId ? replacement : item
          );
          return allCards.length <= VISIBLE_PAIR_COUNT
            ? shuffleArray(updated)
            : updated;
        });
        setRightSlots((prev) => {
          const updated = prev.map((item) =>
            item.word_id === wordId ? replacement : item
          );
          return shuffleArray(updated);
        });
      }, 180);
    } else {
      setCombo(0);
      setWrongCount((prev) => prev + 1);
      setWrongFlash({ wordId, meaningId });
      setSelectedWordId(null);
      setSelectedMeaningId(null);
      outcomesRef.current.push({ word_id: wordId, correct: false });
      window.setTimeout(() => {
        setWrongFlash(null);
      }, 360);
    }
  }

  function handleSelectWord(wordId: number) {
    if (isFinished) return;
    if (selectedWordId === wordId) {
      setSelectedWordId(null);
      return;
    }
    if (selectedMeaningId !== null) {
      evaluatePair(wordId, selectedMeaningId);
      return;
    }
    setSelectedWordId(wordId);
  }

  function handleSelectMeaning(meaningId: number) {
    if (isFinished) return;
    if (selectedMeaningId === meaningId) {
      setSelectedMeaningId(null);
      return;
    }
    if (selectedWordId !== null) {
      evaluatePair(selectedWordId, meaningId);
      return;
    }
    setSelectedMeaningId(meaningId);
  }

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-center shadow-sm">
        <p className="text-sm font-medium text-fg">
          {source === "random"
            ? "Loading Match Sprint with random words..."
            : "Loading Match Sprint from your Word Buffer..."}
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <p className="text-sm font-medium text-fg">{error}</p>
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

  const accuracy =
    correctCount + wrongCount > 0
      ? Math.round((correctCount / (correctCount + wrongCount)) * 100)
      : 100;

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
              <h2 className="text-lg font-semibold text-fg">Match Sprint</h2>
              <span className="rounded-full border border-line bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-fg-secondary">
                {formatWordSourceLabel(source)}
              </span>
            </div>
            <p className="text-xs text-fg-muted">
              Tap a word on the left, then its matching meaning on the right.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-line bg-surface-subtle px-3 py-1 text-xs font-semibold text-fg">
            Score: {score}
          </span>
          <span className="rounded-full border border-line bg-surface-subtle px-3 py-1 text-xs font-medium text-fg-secondary">
            Combo: {combo}x
          </span>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              timeLeft <= 10
                ? "bg-danger-subtle text-danger-fg-strong"
                : "bg-accent text-accent-fg"
            }`}
          >
            ⏱ {timeLeft}s
          </span>
          {!isFinished && (
            <button
              type="button"
              onClick={() => void finishRound()}
              className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg-secondary hover:border-line-hover hover:text-fg"
            >
              End Early
            </button>
          )}
        </div>
      </div>

      {/* Timer Bar */}
      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
        <div
          className="h-full bg-accent transition-all duration-500"
          style={{ width: `${Math.max(0, (timeLeft / totalTime) * 100)}%` }}
        />
      </div>

      {isFinished ? (
        <div className="mt-6 space-y-5 rounded-xl border border-line bg-surface-subtle p-6 text-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
              Round Complete
            </p>
            <h3 className="mt-1 text-2xl font-bold text-fg">
              {score} Points
            </h3>
            <p className="mt-1 text-xs text-fg-muted">
              {correctCount} matches • {wrongCount} misses • {accuracy}% accuracy
              • Best combo {bestCombo}x
            </p>
          </div>

          {source === "random" && (
            <p className="text-xs text-fg-subtle">
              Played in Random Words mode — your Word Buffer mastery was
              untouched.
            </p>
          )}

          {savedSummary && savedSummary.newly_mastered_words.length > 0 && (
            <div className="mx-auto max-w-md rounded-xl border border-line bg-surface p-3.5 text-xs text-fg">
              <p className="font-semibold">
                🎉 Newly Mastered Words ({savedSummary.newly_mastered_words.length})
              </p>
              <p className="mt-1 text-fg-secondary">
                {savedSummary.newly_mastered_words.join(", ")}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handlePlayAgain}
              className="rounded-lg bg-accent px-5 py-2.5 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
            >
              Play Again
            </button>
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg border border-line bg-surface px-4 py-2.5 text-xs font-medium text-fg transition hover:border-line-hover"
            >
              Back to Word Games
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {/* Left Column: Words */}
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
              {source === "random" ? "Random Words" : "Saved Words"}
            </p>
            {leftSlots.map((card) => {
              const isSelected = selectedWordId === card.word_id;
              const isWrong = wrongFlash?.wordId === card.word_id;
              const isCorrect = correctFlashId === card.word_id;

              return (
                <button
                  key={`word-${card.word_id}`}
                  type="button"
                  onClick={() => handleSelectWord(card.word_id)}
                  className={`flex min-h-[72px] w-full flex-col justify-center rounded-xl border px-4 py-3 text-left transition ${
                    isCorrect
                      ? "border-emerald-500 bg-emerald-500/15 text-fg"
                      : isWrong
                        ? "border-danger-line bg-danger-subtle text-danger-fg-strong"
                        : isSelected
                          ? "border-accent bg-accent text-accent-fg shadow-sm"
                          : "border-line bg-surface-subtle text-fg hover:border-line-hover"
                  }`}
                >
                  <span className="text-sm font-semibold">{card.word}</span>
                  <span
                    className={`mt-0.5 text-[11px] ${
                      isSelected ? "opacity-80" : "text-fg-subtle"
                    }`}
                  >
                    {card.category_name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right Column: Meanings */}
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
              Meanings
            </p>
            {rightSlots.map((card) => {
              const isSelected = selectedMeaningId === card.word_id;
              const isWrong = wrongFlash?.meaningId === card.word_id;
              const isCorrect = correctFlashId === card.word_id;

              return (
                <button
                  key={`meaning-${card.word_id}`}
                  type="button"
                  title={card.meaning}
                  onClick={() => handleSelectMeaning(card.word_id)}
                  className={`flex min-h-[72px] w-full items-center rounded-xl border px-4 py-3 text-left text-xs leading-relaxed transition ${
                    isCorrect
                      ? "border-emerald-500 bg-emerald-500/15 text-fg"
                      : isWrong
                        ? "border-danger-line bg-danger-subtle text-danger-fg-strong"
                        : isSelected
                          ? "border-accent bg-accent text-accent-fg shadow-sm"
                          : "border-line bg-surface-subtle text-fg-secondary hover:border-line-hover hover:text-fg"
                  }`}
                >
                  <span className="line-clamp-3">{card.meaning}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
