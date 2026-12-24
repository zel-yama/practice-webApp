"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BufferWordleGame } from "@/components/games/BufferWordleGame";
import { MatchSprintGame } from "@/components/games/MatchSprintGame";
import { MiniCrosswordGame } from "@/components/games/MiniCrosswordGame";
import { usePracticeUser } from "@/components/PracticeShell";
import { apiFetch } from "@/lib/api";
import {
  formatGameTypeLabel,
  formatSessionDate,
  type GameResultPayload,
  type GameResultResponse,
  type GamesOverviewResponse,
  type GameType,
  type GameWordSource,
} from "@/lib/games";

type ActiveGameSession = {
  gameType: GameType;
  source: GameWordSource;
};

function getGameCardTitle(gameType: GameType, source: GameWordSource): string {
  if (gameType === "buffer_wordle") {
    return source === "buffer" ? "My Buffer Wordle" : "Random Wordle";
  }
  return formatGameTypeLabel(gameType);
}

function getRandomModeSubtitle(gameType: GameType): string {
  if (gameType === "match_sprint") {
    return "Fast 60-second pair matching with combo streaks using random English vocabulary.";
  }
  if (gameType === "mini_crossword") {
    return "Auto-generated intersecting crossword built from curated random words and clues.";
  }
  return "Guess a secret random English word in 6 tries with optional meaning & audio clues.";
}

export default function WordGamesPage() {
  const { token } = usePracticeUser();
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  const [overview, setOverview] = useState<GamesOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSource, setSelectedSource] = useState<GameWordSource | null>(
    null
  );
  const [activeGame, setActiveGame] = useState<ActiveGameSession | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  // Automatically default to Random Words when the user's buffer is empty or has no unlocked games.
  const activeSource: GameWordSource =
    selectedSource ?? overview?.recommended_source ?? "buffer";

  useEffect(() => {
    let cancelled = false;

    async function fetchOverview() {
      try {
        const data = await apiFetch<GamesOverviewResponse>("/api/games/overview", {
          headers: {
            Authorization: `Bearer ${tokenRef.current}`,
          },
        });
        if (!cancelled) {
          setOverview(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load your Word Games dashboard."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void fetchOverview();

    return () => {
      cancelled = true;
    };
  }, [refreshNonce]);

  const handleRecordResult = useCallback(
    async (payload: GameResultPayload): Promise<GameResultResponse | null> => {
      try {
        const result = await apiFetch<GameResultResponse>("/api/games/results", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenRef.current}`,
          },
          body: JSON.stringify(payload),
        });
        setRefreshNonce((prev) => prev + 1);
        return result;
      } catch {
        return null;
      }
    },
    []
  );

  function handleBackToHub() {
    setActiveGame(null);
    setRefreshNonce((prev) => prev + 1);
  }

  function handleSwitchActiveGameToRandom() {
    if (!activeGame) return;
    setSelectedSource("random");
    setActiveGame({ gameType: activeGame.gameType, source: "random" });
  }

  if (activeGame?.gameType === "match_sprint") {
    return (
      <MatchSprintGame
        key={`match_sprint-${activeGame.source}`}
        token={token}
        source={activeGame.source}
        onBack={handleBackToHub}
        onSwitchToRandom={handleSwitchActiveGameToRandom}
        onRecordResult={handleRecordResult}
      />
    );
  }

  if (activeGame?.gameType === "mini_crossword") {
    return (
      <MiniCrosswordGame
        key={`mini_crossword-${activeGame.source}`}
        token={token}
        source={activeGame.source}
        onBack={handleBackToHub}
        onSwitchToRandom={handleSwitchActiveGameToRandom}
        onRecordResult={handleRecordResult}
      />
    );
  }

  if (activeGame?.gameType === "buffer_wordle") {
    return (
      <BufferWordleGame
        key={`buffer_wordle-${activeGame.source}`}
        token={token}
        source={activeGame.source}
        onBack={handleBackToHub}
        onSwitchToRandom={handleSwitchActiveGameToRandom}
        onRecordResult={handleRecordResult}
      />
    );
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-fg-subtle">
            Word Games • Memorize or Just Play
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-fg">
            Word Games
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Choose whether to memorize words from your own Word Buffer or jump
            straight in with curated random English words.
          </p>
        </div>

        <Link
          href="/words"
          className="rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-xs font-medium text-fg transition hover:bg-accent hover:text-accent-fg"
        >
          Manage Word Buffer
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-danger-line bg-danger-subtle px-4 py-3 text-sm text-danger-fg-strong"
        >
          {error}
        </div>
      )}

      {isLoading || !overview ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-xl border border-line-subtle bg-surface-subtle p-4"
            />
          ))}
        </div>
      ) : (
        <div className="mt-6 space-y-6 border-t border-line-subtle pt-6">
          {/* Word Source Mode Chooser */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
              Choose Word Mode
            </p>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSelectedSource("buffer")}
                aria-pressed={activeSource === "buffer"}
                className={`rounded-xl border p-4 text-left transition ${
                  activeSource === "buffer"
                    ? "border-accent bg-accent text-accent-fg shadow-xs"
                    : "border-line bg-surface-subtle text-fg hover:border-line-hover"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    Memorize My Word Buffer
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      activeSource === "buffer"
                        ? "bg-surface/20 text-accent-fg"
                        : "border border-line bg-surface text-fg-subtle"
                    }`}
                  >
                    {overview.buffer_empty
                      ? "Empty (0 words)"
                      : `${overview.total_words} saved`}
                  </span>
                </div>
                <p
                  className={`mt-1.5 text-xs leading-5 ${
                    activeSource === "buffer"
                      ? "opacity-85"
                      : "text-fg-muted"
                  }`}
                >
                  Practice your own saved vocabulary — weak words resurface
                  automatically and update your mastery progress.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedSource("random")}
                aria-pressed={activeSource === "random"}
                className={`rounded-xl border p-4 text-left transition ${
                  activeSource === "random"
                    ? "border-accent bg-accent text-accent-fg shadow-xs"
                    : "border-line bg-surface-subtle text-fg hover:border-line-hover"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    Just Play — Random Words
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      activeSource === "random"
                        ? "bg-surface/20 text-accent-fg"
                        : "border border-line bg-surface text-fg-subtle"
                    }`}
                  >
                    Always Ready
                  </span>
                </div>
                <p
                  className={`mt-1.5 text-xs leading-5 ${
                    activeSource === "random"
                      ? "opacity-85"
                      : "text-fg-muted"
                  }`}
                >
                  Play any game right away with {overview.random_pool_size}{" "}
                  curated English words tailored near your level — no buffer
                  needed.
                </p>
              </button>
            </div>
          </div>

          {/* Helpful Empty / Low Buffer Banner */}
          {overview.buffer_empty && activeSource === "random" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle px-4 py-3 text-xs text-fg-secondary">
              <p>
                Your Word Buffer is empty right now, so we put you in{" "}
                <strong className="text-fg">Just Play (Random Words)</strong>{" "}
                mode. Jump into any game below, or save words anytime to
                memorize your own list.
              </p>
              <Link
                href="/words"
                className="shrink-0 font-semibold text-fg underline underline-offset-4 hover:opacity-80"
              >
                Add Words →
              </Link>
            </div>
          )}

          {!overview.buffer_empty &&
            !overview.has_unlocked_buffer_game &&
            activeSource === "random" && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle px-4 py-3 text-xs text-fg-secondary">
                <p>
                  You have{" "}
                  <strong className="text-fg">
                    {overview.total_words} saved{" "}
                    {overview.total_words === 1 ? "word" : "words"}
                  </strong>{" "}
                  so far (save at least 3 single words to unlock your first
                  buffer game). Enjoy{" "}
                  <strong className="text-fg">Just Play (Random Words)</strong>{" "}
                  in the meantime!
                </p>
                <Link
                  href="/words"
                  className="shrink-0 font-semibold text-fg underline underline-offset-4 hover:opacity-80"
                >
                  Add More Words →
                </Link>
              </div>
            )}

          {/* Invisible Mastery Summary (compact & encouraging) */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-line-subtle bg-surface-subtle p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-fg-subtle">
                Saved Words
              </p>
              <p className="mt-1 text-xl font-bold text-fg">
                {overview.total_words}
                <span className="text-xs font-normal text-fg-subtle">
                  {" "}
                  / {overview.max_words}
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-line-subtle bg-surface-subtle p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-fg-subtle">
                New
              </p>
              <p className="mt-1 text-xl font-bold text-fg">
                {overview.new_count}
              </p>
            </div>
            <div className="rounded-xl border border-line-subtle bg-surface-subtle p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-fg-subtle">
                Learning
              </p>
              <p className="mt-1 text-xl font-bold text-fg">
                {overview.learning_count}
              </p>
            </div>
            <div className="rounded-xl border border-line-subtle bg-surface-subtle p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-fg-subtle">
                Mastered
              </p>
              <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {overview.mastered_count}
              </p>
            </div>
          </div>

          {/* Empty Buffer State when user explicitly views Buffer mode */}
          {activeSource === "buffer" && overview.buffer_empty ? (
            <div className="rounded-xl border border-line bg-surface-subtle p-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
                Empty Word Buffer
              </p>
              <h2 className="mt-1 text-lg font-semibold text-fg">
                No saved words to memorize yet
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-fg-muted">
                Save words from Reading, Writing, or your Word Buffer to
                memorize them through games — or switch to Just Play mode and
                play immediately with random words.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedSource("random")}
                  className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
                >
                  Just Play with Random Words
                </button>
                <Link
                  href="/words"
                  className="rounded-lg border border-line bg-surface px-4 py-2 text-xs font-medium text-fg transition hover:border-line-hover"
                >
                  Add Words to Buffer →
                </Link>
              </div>
            </div>
          ) : (
            /* Playable Game Cards */
            <div className="grid gap-4 md:grid-cols-3">
              {overview.games.map((game) => {
                const isRandomMode = activeSource === "random";
                const canPlayInActiveMode = isRandomMode || game.unlocked;
                const displayTitle = getGameCardTitle(
                  game.game_type,
                  activeSource
                );
                const displaySubtitle = isRandomMode
                  ? getRandomModeSubtitle(game.game_type)
                  : game.subtitle;
                const progressPct = Math.min(
                  100,
                  Math.round((game.eligible_words / game.required_words) * 100)
                );

                return (
                  <div
                    key={game.game_type}
                    className="flex flex-col justify-between rounded-xl border border-line bg-surface-subtle p-5 transition hover:border-line-hover"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-semibold text-fg">
                          {displayTitle}
                        </h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            canPlayInActiveMode
                              ? "bg-accent text-accent-fg"
                              : "border border-line bg-surface text-fg-subtle"
                          }`}
                        >
                          {isRandomMode
                            ? "Just Play"
                            : game.unlocked
                              ? "Ready"
                              : "Locked"}
                        </span>
                      </div>

                      <p className="mt-2 text-xs leading-5 text-fg-muted">
                        {displaySubtitle}
                      </p>

                      {!canPlayInActiveMode ? (
                        <div className="mt-4 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-fg-subtle">
                            <span>{game.requirement_note}</span>
                            <span>
                              {game.eligible_words}/{game.required_words}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                            <div
                              className="h-full bg-accent"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="mt-4 flex flex-wrap gap-3 text-[11px] text-fg-subtle">
                          <span>
                            Best:{" "}
                            <strong className="text-fg">
                              {game.best_score}
                            </strong>
                          </span>
                          <span>
                            Played:{" "}
                            <strong className="text-fg">
                              {game.sessions_played}
                            </strong>
                          </span>
                          <span>
                            Pool:{" "}
                            <strong className="text-fg">
                              {isRandomMode
                                ? `${overview.random_pool_size} random`
                                : `${game.eligible_words} saved`}
                            </strong>
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="mt-5 space-y-2">
                      {canPlayInActiveMode ? (
                        <button
                          type="button"
                          onClick={() =>
                            setActiveGame({
                              gameType: game.game_type,
                              source: activeSource,
                            })
                          }
                          className="w-full rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
                        >
                          Play {displayTitle}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveGame({
                                gameType: game.game_type,
                                source: "random",
                              })
                            }
                            className="w-full rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
                          >
                            Just Play (Random Words)
                          </button>
                          <Link
                            href="/words"
                            className="block w-full rounded-lg border border-line bg-surface px-4 py-2 text-center text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
                          >
                            Add More Words →
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Recent Game Sessions */}
          {overview.recent_sessions.length > 0 && (
            <div className="rounded-xl border border-line-subtle bg-surface-subtle p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-fg">
                  Recent Sessions
                </h2>
                <span className="text-xs text-fg-subtle">
                  {overview.total_sessions} total played
                </span>
              </div>

              <div className="mt-3 divide-y divide-line-subtle">
                {overview.recent_sessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-semibold text-fg">
                        {formatGameTypeLabel(session.game_type)}
                      </span>
                      <span className="text-fg-subtle">
                        {session.correct_count} correct • {session.wrong_count}{" "}
                        missed ({session.words_practiced} words)
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 font-semibold text-fg">
                        {session.score} pts
                      </span>
                      <span className="text-fg-subtle">
                        {formatSessionDate(session.created_at)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
