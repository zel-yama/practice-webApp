"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import {
  formatWordSourceLabel,
  type CrosswordPlacedWord,
  type CrosswordPuzzleResponse,
  type GameResultPayload,
  type GameResultResponse,
  type GameWordSource,
  type WordOutcomeItem,
} from "@/lib/games";

type MiniCrosswordGameProps = {
  token: string;
  source: GameWordSource;
  onBack: () => void;
  onSwitchToRandom: () => void;
  onRecordResult: (
    payload: GameResultPayload
  ) => Promise<GameResultResponse | null>;
};

function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

function getWordCells(word: CrosswordPlacedWord): Array<{ row: number; col: number }> {
  const cells: Array<{ row: number; col: number }> = [];
  for (let i = 0; i < word.length; i += 1) {
    cells.push({
      row: word.direction === "down" ? word.row + i : word.row,
      col: word.direction === "across" ? word.col + i : word.col,
    });
  }
  return cells;
}

export function MiniCrosswordGame({
  token,
  source,
  onBack,
  onSwitchToRandom,
  onRecordResult,
}: MiniCrosswordGameProps) {
  const [puzzle, setPuzzle] = useState<CrosswordPuzzleResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [entries, setEntries] = useState<Record<string, string>>({});
  const [revealedCells, setRevealedCells] = useState<Set<string>>(new Set());
  const [activeWordKey, setActiveWordKey] = useState<string | null>(null);
  const [activeCell, setActiveCell] = useState<{ row: number; col: number } | null>(
    null
  );
  const [showExamples, setShowExamples] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);
  const [savedSummary, setSavedSummary] = useState<GameResultResponse | null>(
    null
  );

  const [puzzleNonce, setPuzzleNonce] = useState(0);
  const startedAtRef = useRef<number>(0);
  const submittedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function fetchPuzzle() {
      try {
        const data = await apiFetch<CrosswordPuzzleResponse>(
          `/api/games/mini-crossword?max_words=6&source=${source}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (cancelled) return;
        startedAtRef.current = Date.now();
        setPuzzle(data);
        setError(null);
        const firstWord = data.words[0];
        if (firstWord) {
          setActiveWordKey(`${firstWord.number}-${firstWord.direction}`);
          setActiveCell({ row: firstWord.row, col: firstWord.col });
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not generate a Mini Crossword right now."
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

  function handleNewPuzzle() {
    setIsLoading(true);
    setError(null);
    setEntries({});
    setRevealedCells(new Set());
    setHintsUsed(0);
    setShowExamples(false);
    setIsCompleted(false);
    setSavedSummary(null);
    submittedRef.current = false;
    setPuzzleNonce((prev) => prev + 1);
  }

  // Build lookup maps for active cells, expected letters, clue numbers, and word memberships.
  const gridMeta = useMemo(() => {
    const solution = new Map<string, string>();
    const startNumbers = new Map<string, number>();
    const cellWords = new Map<string, CrosswordPlacedWord[]>();

    if (!puzzle) {
      return { solution, startNumbers, cellWords };
    }

    for (const word of puzzle.words) {
      const start = cellKey(word.row, word.col);
      if (!startNumbers.has(start)) {
        startNumbers.set(start, word.number);
      }
      const cells = getWordCells(word);
      cells.forEach((cell, idx) => {
        const key = cellKey(cell.row, cell.col);
        solution.set(key, word.answer[idx]);
        const list = cellWords.get(key) ?? [];
        list.push(word);
        cellWords.set(key, list);
      });
    }

    return { solution, startNumbers, cellWords };
  }, [puzzle]);

  const activeWord = useMemo(() => {
    if (!puzzle || !activeWordKey) return null;
    return (
      puzzle.words.find((w) => `${w.number}-${w.direction}` === activeWordKey) ??
      puzzle.words[0] ??
      null
    );
  }, [puzzle, activeWordKey]);

  const solvedWordKeys = useMemo(() => {
    const solved = new Set<string>();
    if (!puzzle) return solved;
    for (const word of puzzle.words) {
      const cells = getWordCells(word);
      const isSolved = cells.every(
        (cell, idx) => entries[cellKey(cell.row, cell.col)] === word.answer[idx]
      );
      if (isSolved) {
        solved.add(`${word.number}-${word.direction}`);
      }
    }
    return solved;
  }, [puzzle, entries]);

  const activeWordCellKeys = useMemo(() => {
    const set = new Set<string>();
    if (!activeWord) return set;
    for (const cell of getWordCells(activeWord)) {
      set.add(cellKey(cell.row, cell.col));
    }
    return set;
  }, [activeWord]);

  const submitPuzzleResult = useCallback(
    async (currentEntries: Record<string, string>, currentHints: number) => {
      if (!puzzle || submittedRef.current) return;
      submittedRef.current = true;
      setIsCompleted(true);

      const outcomes: WordOutcomeItem[] = puzzle.words.map((word) => {
        const cells = getWordCells(word);
        const solved = cells.every(
          (cell, idx) =>
            currentEntries[cellKey(cell.row, cell.col)] === word.answer[idx]
        );
        return { word_id: word.word_id, correct: solved };
      });

      const solvedCount = outcomes.filter((item) => item.correct).length;
      const baseScore = solvedCount * 30;
      const penalty = currentHints * 5;
      const finalScore = Math.max(0, baseScore - penalty);
      const durationSeconds = Math.max(
        1,
        Math.round((Date.now() - startedAtRef.current) / 1000)
      );

      const saved = await onRecordResult({
        game_type: "mini_crossword",
        source,
        score: finalScore,
        duration_seconds: durationSeconds,
        outcomes,
      });
      if (saved) {
        setSavedSummary(saved);
      }
    },
    [puzzle, onRecordResult, source]
  );

  // Automatically complete when every single cell in the crossword matches the solution.
  useEffect(() => {
    if (!puzzle || isCompleted || gridMeta.solution.size === 0) return;
    const allCorrect = Array.from(gridMeta.solution.entries()).every(
      ([key, letter]) => entries[key] === letter
    );
    if (allCorrect) {
      void submitPuzzleResult(entries, hintsUsed);
    }
  }, [puzzle, isCompleted, gridMeta.solution, entries, hintsUsed, submitPuzzleResult]);

  const moveCursor = useCallback(
    (step: 1 | -1) => {
      if (!activeWord || !activeCell) return;
      const cells = getWordCells(activeWord);
      const currentIdx = cells.findIndex(
        (c) => c.row === activeCell.row && c.col === activeCell.col
      );
      if (currentIdx === -1) return;
      const nextIdx = currentIdx + step;
      if (nextIdx >= 0 && nextIdx < cells.length) {
        setActiveCell(cells[nextIdx]);
      }
    },
    [activeWord, activeCell]
  );

  const handleLetterInput = useCallback(
    (letter: string) => {
      if (!activeCell || isCompleted) return;
      const upper = letter.toUpperCase();
      if (!/^[A-Z]$/.test(upper)) return;

      const key = cellKey(activeCell.row, activeCell.col);
      setEntries((prev) => ({ ...prev, [key]: upper }));
      moveCursor(1);
    },
    [activeCell, isCompleted, moveCursor]
  );

  const handleBackspace = useCallback(() => {
    if (!activeCell || isCompleted) return;
    const key = cellKey(activeCell.row, activeCell.col);
    if (entries[key]) {
      setEntries((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    moveCursor(-1);
  }, [activeCell, entries, isCompleted, moveCursor]);

  // Listen to physical keyboard input while playing the crossword.
  useEffect(() => {
    if (!puzzle || isCompleted) return;

    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (/^[a-zA-Z]$/.test(event.key) && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        handleLetterInput(event.key);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        handleBackspace();
      } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        moveCursor(1);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        moveCursor(-1);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [puzzle, isCompleted, handleLetterInput, handleBackspace, moveCursor]);

  function handleSelectCell(row: number, col: number) {
    const key = cellKey(row, col);
    const wordsAtCell = gridMeta.cellWords.get(key) ?? [];
    if (wordsAtCell.length === 0) return;

    // Clicking the already-selected intersection toggles between Across and Down.
    if (
      activeCell &&
      activeCell.row === row &&
      activeCell.col === col &&
      wordsAtCell.length > 1
    ) {
      const other = wordsAtCell.find(
        (w) => `${w.number}-${w.direction}` !== activeWordKey
      );
      if (other) {
        setActiveWordKey(`${other.number}-${other.direction}`);
      }
      return;
    }

    setActiveCell({ row, col });
    const currentMatch = wordsAtCell.find(
      (w) => `${w.number}-${w.direction}` === activeWordKey
    );
    if (!currentMatch) {
      setActiveWordKey(`${wordsAtCell[0].number}-${wordsAtCell[0].direction}`);
    }
  }

  function handleSelectClue(word: CrosswordPlacedWord) {
    setActiveWordKey(`${word.number}-${word.direction}`);
    const cells = getWordCells(word);
    const firstEmpty =
      cells.find((c) => !entries[cellKey(c.row, c.col)]) ?? cells[0];
    setActiveCell(firstEmpty);
  }

  function handleRevealLetter() {
    if (!activeCell || isCompleted) return;
    const key = cellKey(activeCell.row, activeCell.col);
    const expected = gridMeta.solution.get(key);
    if (!expected) return;

    setEntries((prev) => ({ ...prev, [key]: expected }));
    setRevealedCells((prev) => new Set(prev).add(key));
    setHintsUsed((prev) => prev + 1);
    moveCursor(1);
  }

  function handleRevealAllAndFinish() {
    if (!puzzle || isCompleted) return;
    void submitPuzzleResult(entries, hintsUsed);
    const fullSolution: Record<string, string> = {};
    gridMeta.solution.forEach((letter, key) => {
      fullSolution[key] = letter;
    });
    setEntries(fullSolution);
  }

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-center shadow-sm">
        <p className="text-sm font-medium text-fg">
          {source === "random"
            ? "Generating an intersecting Mini Crossword with random words..."
            : "Generating an intersecting Mini Crossword from your Word Buffer..."}
        </p>
      </div>
    );
  }

  if (error || !puzzle) {
    return (
      <div className="space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <p className="text-sm font-medium text-fg">
          {error ?? "Could not load Mini Crossword."}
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

  const acrossWords = puzzle.words.filter((w) => w.direction === "across");
  const downWords = puzzle.words.filter((w) => w.direction === "down");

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
              <h2 className="text-lg font-semibold text-fg">Mini Crossword</h2>
              <span className="rounded-full border border-line bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-fg-secondary">
                {formatWordSourceLabel(source)}
              </span>
            </div>
            <p className="text-xs text-fg-muted">
              Click any square or clue and type letters (or tap the letter bank
              below).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-line bg-surface-subtle px-3 py-1 text-xs font-semibold text-fg">
            Solved: {solvedWordKeys.size}/{puzzle.words.length}
          </span>
          {!isCompleted && (
            <>
              <button
                type="button"
                onClick={handleRevealLetter}
                className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
              >
                Reveal Letter
              </button>
              <button
                type="button"
                onClick={() => setShowExamples((prev) => !prev)}
                className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
              >
                {showExamples ? "Hide Examples" : "Show Example Clues"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Active Clue Highlight */}
      {activeWord && !isCompleted && (
        <div className="mt-4 rounded-xl border border-line bg-surface-subtle px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-accent px-2.5 py-0.5 font-semibold text-accent-fg">
              {activeWord.number}{" "}
              {activeWord.direction === "across" ? "Across" : "Down"}
            </span>
            <span className="text-fg-subtle">
              ({activeWord.length} letters • {activeWord.category_name})
            </span>
          </div>
          <p className="mt-1.5 text-sm font-medium text-fg">
            {activeWord.meaning}
          </p>
          {showExamples && activeWord.blanked_example && (
            <p className="mt-1 text-xs italic text-fg-muted">
              Example: &ldquo;{activeWord.blanked_example}&rdquo;
            </p>
          )}
        </div>
      )}

      {/* Completion Banner */}
      {isCompleted && (
        <div className="mt-4 space-y-3 rounded-xl border border-line bg-surface-subtle p-5 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
            Crossword Complete
          </p>
          <h3 className="text-xl font-bold text-fg">
            {savedSummary
              ? `${savedSummary.session.score} Points • ${savedSummary.session.correct_count}/${puzzle.words.length} Solved`
              : `${solvedWordKeys.size}/${puzzle.words.length} Solved`}
          </h3>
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
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleNewPuzzle}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg hover:bg-accent-hover"
            >
              New Crossword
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
      )}

      {/* Main Grid + Clues */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-4">
          {/* Interactive Crossword Grid */}
          <div className="overflow-x-auto rounded-xl border border-line-subtle bg-surface-subtle p-4">
            <div
              className="mx-auto grid w-fit gap-1"
              style={{
                gridTemplateColumns: `repeat(${puzzle.cols}, minmax(32px, 42px))`,
              }}
            >
              {Array.from({ length: puzzle.rows }).map((_, rowIdx) =>
                Array.from({ length: puzzle.cols }).map((__, colIdx) => {
                  const key = cellKey(rowIdx, colIdx);
                  const hasLetter = gridMeta.solution.has(key);

                  if (!hasLetter) {
                    return <div key={key} className="aspect-square" />;
                  }

                  const value = entries[key] ?? "";
                  const clueNum = gridMeta.startNumbers.get(key);
                  const isActiveCell =
                    activeCell?.row === rowIdx && activeCell?.col === colIdx;
                  const isInActiveWord = activeWordCellKeys.has(key);
                  const wordsHere = gridMeta.cellWords.get(key) ?? [];
                  const isPartOfSolved = wordsHere.some((w) =>
                    solvedWordKeys.has(`${w.number}-${w.direction}`)
                  );
                  const isRevealed = revealedCells.has(key);

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectCell(rowIdx, colIdx)}
                      className={`relative flex aspect-square items-center justify-center rounded-md border text-sm font-bold uppercase transition ${
                        isActiveCell
                          ? "border-accent bg-accent text-accent-fg ring-2 ring-accent/40"
                          : isPartOfSolved
                            ? "border-emerald-500/60 bg-emerald-500/15 text-fg"
                            : isInActiveWord
                              ? "border-line-strong bg-surface text-fg"
                              : "border-line bg-surface text-fg-secondary hover:border-line-hover"
                      }`}
                    >
                      {clueNum && (
                        <span
                          className={`absolute top-0.5 left-1 text-[9px] leading-none font-semibold ${
                            isActiveCell ? "opacity-90" : "text-fg-subtle"
                          }`}
                        >
                          {clueNum}
                        </span>
                      )}
                      <span className={isRevealed ? "underline" : ""}>
                        {value}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Clickable Letter Bank (Words of Wonders tactile touch) */}
          {!isCompleted && (
            <div className="rounded-xl border border-line-subtle bg-surface-subtle p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                  Letter Bank (Click or Type)
                </span>
                <button
                  type="button"
                  onClick={handleRevealAllAndFinish}
                  className="text-xs font-medium text-fg-muted underline underline-offset-4 hover:text-fg"
                >
                  Give Up &amp; Show Answers
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {puzzle.letter_bank.map((letter) => (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => handleLetterInput(letter)}
                    className="h-9 w-9 rounded-lg border border-line bg-surface text-xs font-bold text-fg transition hover:border-line-hover hover:bg-accent hover:text-accent-fg"
                  >
                    {letter}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleBackspace}
                  className="rounded-lg border border-line bg-surface px-3 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
                >
                  ⌫ Erase
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Across & Down Clue Lists */}
        <div className="space-y-4">
          {acrossWords.length > 0 && (
            <div className="rounded-xl border border-line-subtle bg-surface-subtle p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
                Across
              </h3>
              <ul className="mt-2.5 space-y-2">
                {acrossWords.map((word) => {
                  const key = `${word.number}-${word.direction}`;
                  const isActive = activeWordKey === key;
                  const isSolved = solvedWordKeys.has(key);

                  return (
                    <li key={key}>
                      <button
                        type="button"
                        onClick={() => handleSelectClue(word)}
                        className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition ${
                          isActive
                            ? "border-accent bg-surface text-fg shadow-xs"
                            : "border-transparent hover:border-line hover:bg-surface"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-fg">
                            {word.number}. ({word.length})
                          </span>
                          {isSolved && (
                            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              ✓ {word.answer}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-fg-secondary">
                          {word.meaning}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {downWords.length > 0 && (
            <div className="rounded-xl border border-line-subtle bg-surface-subtle p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
                Down
              </h3>
              <ul className="mt-2.5 space-y-2">
                {downWords.map((word) => {
                  const key = `${word.number}-${word.direction}`;
                  const isActive = activeWordKey === key;
                  const isSolved = solvedWordKeys.has(key);

                  return (
                    <li key={key}>
                      <button
                        type="button"
                        onClick={() => handleSelectClue(word)}
                        className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition ${
                          isActive
                            ? "border-accent bg-surface text-fg shadow-xs"
                            : "border-transparent hover:border-line hover:bg-surface"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-fg">
                            {word.number}. ({word.length})
                          </span>
                          {isSolved && (
                            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              ✓ {word.answer}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-fg-secondary">
                          {word.meaning}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
