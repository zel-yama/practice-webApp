"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePracticeUser } from "@/components/PracticeShell";
import { apiFetch } from "@/lib/api";
import {
  type AdaptedNewsArticle,
  type AdaptedVocabularyItem,
  CEFR_LEVELS,
  CEFR_SHORT_DESCRIPTIONS,
  type EnglishLevel,
  formatAdapterSourceLabel,
  formatPublishedDate,
  type NewsArticle,
  type NewsFeedResponse,
  normalizeEnglishLevel,
  splitIntoParagraphs,
} from "@/lib/news";
import { type WordCategoryListResponse } from "@/lib/words";

type ReaderViewMode = "adapted" | "original";

export default function ReadingPage() {
  const { user, token } = usePracticeUser();
  const userDefaultLevel = normalizeEnglishLevel(user.english_level);

  const [selectedInterest, setSelectedInterest] = useState<string>("all");
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [isCached, setIsCached] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [fetchRequest, setFetchRequest] = useState({
    nonce: 0,
    forceRefresh: false,
  });

  // Level adaptation state for the currently opened article.
  const [viewMode, setViewMode] = useState<ReaderViewMode>("adapted");
  const [readerLevel, setReaderLevel] = useState<EnglishLevel>(userDefaultLevel);
  const [adaptedCache, setAdaptedCache] = useState<
    Record<string, AdaptedNewsArticle>
  >({});
  const [isAdapting, setIsAdapting] = useState(false);
  const [adaptError, setAdaptError] = useState<string | null>(null);
  const [adaptNonce, setAdaptNonce] = useState(0);

  // Word Buffer save state for extracted key vocabulary.
  const [defaultWordCategoryId, setDefaultWordCategoryId] = useState<
    number | null
  >(null);
  const [savedWordKeys, setSavedWordKeys] = useState<Set<string>>(new Set());
  const [savingWordKey, setSavingWordKey] = useState<string | null>(null);
  const [vocabFeedback, setVocabFeedback] = useState<string | null>(null);

  // Keep latest JWT in a ref so background token refreshes do not reload the news feed.
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // Keep a ref to the in-memory adapted cache so effects can check cache hits synchronously.
  const adaptedCacheRef = useRef(adaptedCache);
  useEffect(() => {
    adaptedCacheRef.current = adaptedCache;
  }, [adaptedCache]);

  useEffect(() => {
    let cancelled = false;

    async function loadNews() {
      const params = new URLSearchParams({
        topic: selectedInterest,
        limit: "12",
      });
      if (fetchRequest.forceRefresh) {
        params.set("refresh", "true");
      }

      try {
        const data = await apiFetch<NewsFeedResponse>(
          `/api/news?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${tokenRef.current}`,
            },
          }
        );

        if (cancelled) {
          return;
        }

        setArticles(data.articles);
        setIsCached(data.cached);
        setError(null);
      } catch (err) {
        if (cancelled) {
          return;
        }
        setArticles([]);
        setError(
          err instanceof Error
            ? err.message
            : "Could not load news articles right now."
        );
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadNews();

    return () => {
      cancelled = true;
    };
  }, [selectedInterest, fetchRequest]);

  // Adapt the opened article to the selected CEFR level on demand (with client + server caching).
  useEffect(() => {
    if (!activeArticle || viewMode !== "adapted") {
      return;
    }

    const articleToAdapt = activeArticle;
    const cacheKey = `${articleToAdapt.id}::${readerLevel}`;
    if (adaptedCacheRef.current[cacheKey]) {
      setIsAdapting(false);
      setAdaptError(null);
      return;
    }

    let cancelled = false;

    async function adaptArticle() {
      setIsAdapting(true);
      setAdaptError(null);
      try {
        const adapted = await apiFetch<AdaptedNewsArticle>("/api/news/adapt", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenRef.current}`,
          },
          body: JSON.stringify({
            article_id: articleToAdapt.id,
            title: articleToAdapt.title,
            summary: articleToAdapt.summary,
            content: articleToAdapt.content,
            target_level: readerLevel,
          }),
        });

        if (cancelled) {
          return;
        }

        setAdaptedCache((prev) => ({
          ...prev,
          [cacheKey]: adapted,
        }));
      } catch (err) {
        if (cancelled) {
          return;
        }
        setAdaptError(
          err instanceof Error
            ? err.message
            : "Could not adapt this article right now."
        );
      } finally {
        if (!cancelled) {
          setIsAdapting(false);
        }
      }
    }

    void adaptArticle();

    return () => {
      cancelled = true;
    };
  }, [activeArticle, viewMode, readerLevel, adaptNonce]);

  function handleOpenArticle(article: NewsArticle) {
    setActiveArticle(article);
    setReaderLevel(userDefaultLevel);
    setViewMode("adapted");
    setAdaptError(null);
    setVocabFeedback(null);
  }

  function handleSelectInterest(topic: string) {
    if (topic === selectedInterest && !error) {
      return;
    }
    setActiveArticle(null);
    setError(null);
    setIsLoading(true);
    setSelectedInterest(topic);
    setFetchRequest((prev) => ({
      nonce: prev.nonce + 1,
      forceRefresh: false,
    }));
  }

  function handleRefresh() {
    setError(null);
    setIsLoading(true);
    setFetchRequest((prev) => ({
      nonce: prev.nonce + 1,
      forceRefresh: true,
    }));
  }

  function handleSelectReaderLevel(nextLevel: EnglishLevel) {
    setReaderLevel(nextLevel);
    setViewMode("adapted");
    setAdaptError(null);
  }

  function handleRetryAdapt() {
    setAdaptError(null);
    setViewMode("adapted");
    setAdaptNonce((prev) => prev + 1);
  }

  async function ensureDefaultWordCategoryId(): Promise<number> {
    if (defaultWordCategoryId) {
      return defaultWordCategoryId;
    }
    const categoriesData = await apiFetch<WordCategoryListResponse>(
      "/api/words/categories",
      {
        headers: {
          Authorization: `Bearer ${tokenRef.current}`,
        },
      }
    );
    const preferred =
      categoriesData.categories.find(
        (cat) => cat.name.toLowerCase() === "daily life"
      ) ?? categoriesData.categories[0];

    if (!preferred) {
      throw new Error("Could not find a Word Buffer category.");
    }
    setDefaultWordCategoryId(preferred.id);
    return preferred.id;
  }

  async function handleSaveVocabWord(item: AdaptedVocabularyItem) {
    const key = item.word.toLowerCase();
    setSavingWordKey(key);
    setVocabFeedback(null);

    try {
      const categoryId = await ensureDefaultWordCategoryId();
      await apiFetch("/api/words", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify({
          word: item.word,
          meaning: item.meaning,
          example: item.example,
          category_id: categoryId,
        }),
      });
      setSavedWordKeys((prev) => new Set(prev).add(key));
      setVocabFeedback(`Saved "${item.word}" to your Word Buffer.`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not save this word.";
      if (message.toLowerCase().includes("already")) {
        setSavedWordKeys((prev) => new Set(prev).add(key));
      }
      setVocabFeedback(message);
    } finally {
      setSavingWordKey(null);
    }
  }

  if (activeArticle) {
    const cacheKey = `${activeArticle.id}::${readerLevel}`;
    const adaptedArticle = adaptedCache[cacheKey] ?? null;
    const showingAdapted = viewMode === "adapted" && adaptedArticle !== null;
    const showingOriginalFallback =
      viewMode === "adapted" && !isAdapting && adaptedArticle === null;

    const displayTitle = showingAdapted
      ? adaptedArticle.adapted_title
      : activeArticle.title;
    const displaySummary = showingAdapted
      ? adaptedArticle.adapted_summary
      : activeArticle.summary;
    const displayParagraphs = showingAdapted
      ? adaptedArticle.adapted_paragraphs
      : splitIntoParagraphs(activeArticle.content);
    const displayReadingMinutes = showingAdapted
      ? adaptedArticle.reading_time_minutes
      : activeArticle.reading_time_minutes;

    return (
      <article className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-4">
          <button
            type="button"
            onClick={() => setActiveArticle(null)}
            className="rounded-lg border border-line bg-surface-subtle px-3.5 py-1.5 text-xs font-medium text-fg transition hover:border-line-hover"
          >
            ← Back to Articles
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-medium capitalize text-accent-fg">
              {activeArticle.topic}
            </span>
            <span className="rounded-full border border-line bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-fg-secondary">
              {displayReadingMinutes} min read
            </span>
            {showingAdapted && (
              <span className="rounded-full border border-line bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-fg-secondary">
                {formatAdapterSourceLabel(adaptedArticle.ai_source)}
                {adaptedArticle.cached ? " • Cached" : ""}
              </span>
            )}
          </div>
        </div>

        {/* CEFR Adaptation Control Bar */}
        <div className="mt-4 space-y-3 rounded-xl border border-line-subtle bg-surface-subtle p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-fg">
                English Level Adaptation
              </p>
              <p className="text-[11px] text-fg-muted">
                Your profile level is{" "}
                <strong className="text-fg">CEFR {userDefaultLevel}</strong>.
                Switch levels anytime to read easier or harder English.
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("adapted")}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  viewMode === "adapted"
                    ? "bg-accent text-accent-fg"
                    : "text-fg-secondary hover:text-fg"
                }`}
              >
                Adapted ({readerLevel})
              </button>
              <button
                type="button"
                onClick={() => setViewMode("original")}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  viewMode === "original"
                    ? "bg-accent text-accent-fg"
                    : "text-fg-secondary hover:text-fg"
                }`}
              >
                Original
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CEFR_LEVELS.map((level) => {
              const isSelected = viewMode === "adapted" && readerLevel === level;
              const isUserLevel = level === userDefaultLevel;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => handleSelectReaderLevel(level)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                    isSelected
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-line bg-surface text-fg-secondary hover:border-line-hover hover:text-fg"
                  }`}
                >
                  {level} • {CEFR_SHORT_DESCRIPTIONS[level]}
                  {isUserLevel ? " ★" : ""}
                </button>
              );
            })}
          </div>
        </div>

        {/* Adaptation Error Banner (falls back to original text below) */}
        {adaptError && viewMode === "adapted" && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-line bg-warning-subtle px-4 py-3 text-xs text-warning-fg"
          >
            <div>
              <p className="font-semibold">
                Could not adapt to CEFR {readerLevel} — showing original article
                instead.
              </p>
              <p className="mt-0.5 opacity-90">{adaptError}</p>
            </div>
            <button
              type="button"
              onClick={handleRetryAdapt}
              className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg transition hover:border-line-hover"
            >
              Retry Adaptation
            </button>
          </div>
        )}

        {/* Loading State while Adapting */}
        {viewMode === "adapted" && isAdapting ? (
          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle px-4 py-3">
              <p className="text-xs font-medium text-fg">
                Adapting this article for CEFR {readerLevel} (
                {CEFR_SHORT_DESCRIPTIONS[readerLevel]})...
              </p>
              <button
                type="button"
                onClick={() => setViewMode("original")}
                className="text-xs font-medium text-fg-secondary underline underline-offset-4 hover:text-fg"
              >
                Read Original while waiting
              </button>
            </div>

            <div className="animate-pulse space-y-3 pt-2">
              <div className="h-7 w-4/5 rounded bg-skeleton" />
              <div className="h-4 w-2/5 rounded bg-skeleton" />
              <div className="h-20 w-full rounded-xl bg-skeleton" />
              <div className="h-4 w-full rounded bg-skeleton" />
              <div className="h-4 w-11/12 rounded bg-skeleton" />
              <div className="h-4 w-5/6 rounded bg-skeleton" />
              <div className="h-4 w-full rounded bg-skeleton" />
            </div>
          </div>
        ) : (
          <>
            <header className="mt-6">
              {showingAdapted && (
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-subtle">
                  Adapted for {adaptedArticle.level_label}
                </p>
              )}
              {viewMode === "original" && (
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-subtle">
                  Original Article (Unmodified)
                </p>
              )}
              {showingOriginalFallback && (
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-subtle">
                  Original Article (Fallback)
                </p>
              )}

              <h1 className="text-2xl font-semibold leading-snug tracking-tight text-fg sm:text-3xl">
                {displayTitle}
              </h1>
              <p className="mt-2 text-xs text-fg-subtle">
                {activeArticle.source} •{" "}
                {formatPublishedDate(activeArticle.published_at)}
              </p>
              {displaySummary && (
                <p className="mt-4 rounded-xl border border-line-subtle bg-surface-subtle p-4 text-sm leading-6 text-fg-secondary">
                  {displaySummary}
                </p>
              )}
            </header>

            {activeArticle.image_url && (
              <div className="mt-6 overflow-hidden rounded-xl border border-line-subtle bg-surface-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeArticle.image_url}
                  alt={displayTitle}
                  loading="lazy"
                  className="max-h-80 w-full object-cover"
                />
              </div>
            )}

            <div className="mt-6 space-y-4 text-[15px] leading-8 text-fg-secondary">
              {displayParagraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>

            {/* Key Vocabulary extracted for the user's CEFR level */}
            {showingAdapted && adaptedArticle.key_vocabulary.length > 0 && (
              <section className="mt-8 rounded-xl border border-line bg-surface-subtle p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-fg">
                      Key Vocabulary ({adaptedArticle.level_label})
                    </h2>
                    <p className="mt-0.5 text-xs text-fg-muted">
                      Save useful words from this article straight to your Word
                      Buffer.
                    </p>
                  </div>
                  {vocabFeedback && (
                    <span className="text-xs font-medium text-fg-secondary">
                      {vocabFeedback}
                    </span>
                  )}
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {adaptedArticle.key_vocabulary.map((item) => {
                    const key = item.word.toLowerCase();
                    const isSaved = savedWordKeys.has(key);
                    const isSaving = savingWordKey === key;

                    return (
                      <div
                        key={key}
                        className="flex flex-col justify-between rounded-lg border border-line bg-surface p-3.5"
                      >
                        <div>
                          <p className="text-sm font-semibold text-fg">
                            {item.word}
                          </p>
                          <p className="mt-1 text-xs text-fg-secondary">
                            {item.meaning}
                          </p>
                          <p className="mt-1.5 text-xs italic text-fg-muted">
                            &ldquo;{item.example}&rdquo;
                          </p>
                        </div>

                        <div className="mt-3">
                          <button
                            type="button"
                            disabled={isSaved || isSaving}
                            onClick={() => void handleSaveVocabWord(item)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                              isSaved
                                ? "border border-line bg-surface-muted text-fg-subtle"
                                : "bg-accent text-accent-fg hover:bg-accent-hover disabled:opacity-60"
                            }`}
                          >
                            {isSaved
                              ? "✓ Saved to Word Buffer"
                              : isSaving
                                ? "Saving..."
                                : "+ Save to Word Buffer"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-5">
          <button
            type="button"
            onClick={() => setActiveArticle(null)}
            className="rounded-lg border border-line bg-surface px-4 py-2 text-xs font-medium text-fg transition hover:border-line-hover"
          >
            ← Back to Articles
          </button>
          <a
            href={activeArticle.url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
          >
            Open Original on The Guardian ↗
          </a>
        </footer>
      </article>
    );
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-fg-subtle">
            Skill 01 • Reading
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-fg">
            Reading Practice
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Real English articles matched to your interests and automatically
            adapted for your{" "}
            <strong className="text-fg">
              CEFR {userDefaultLevel} ({CEFR_SHORT_DESCRIPTIONS[userDefaultLevel]}
              )
            </strong>{" "}
            level.{" "}
            <Link
              href="/profile"
              className="underline underline-offset-4 hover:text-fg"
            >
              Change level
            </Link>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full border border-line bg-surface-muted px-3 py-1 text-xs font-medium text-fg-secondary">
            CEFR {userDefaultLevel}
          </span>
          <span className="rounded-full border border-line bg-surface-muted px-3 py-1 text-xs font-medium text-fg-secondary">
            The Guardian
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-fg transition hover:bg-accent hover:text-accent-fg disabled:cursor-not-allowed disabled:border-line disabled:text-fg-faint"
          >
            {isLoading ? "Loading..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* Topic Filter Pills */}
      <div className="mt-6 space-y-5 border-t border-line-subtle pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSelectInterest("all")}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                selectedInterest === "all"
                  ? "bg-accent text-accent-fg"
                  : "border border-line bg-surface-subtle text-fg-secondary hover:border-line-hover"
              }`}
            >
              All My Topics
            </button>
            {user.interests.map((interest) => (
              <button
                key={interest}
                type="button"
                onClick={() => handleSelectInterest(interest)}
                className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition ${
                  selectedInterest === interest
                    ? "bg-accent text-accent-fg"
                    : "border border-line bg-surface-subtle text-fg-secondary hover:border-line-hover"
                }`}
              >
                {interest}
              </button>
            ))}
          </div>

          {!isLoading && !error && (
            <p className="text-xs text-fg-subtle">
              {articles.length} {articles.length === 1 ? "article" : "articles"}{" "}
              • {isCached ? "Cached" : "Live"}
            </p>
          )}
        </div>

        {/* Error State */}
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-strong bg-surface-muted p-4 text-sm text-fg"
          >
            <div>
              <p className="font-medium">Unable to load news articles</p>
              <p className="mt-0.5 text-xs text-fg-secondary">{error}</p>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              className="rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {isLoading && (
          <div className="grid gap-4 sm:grid-cols-2">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="animate-pulse rounded-xl border border-line-subtle bg-surface-subtle p-4"
              >
                <div className="h-36 rounded-lg bg-skeleton" />
                <div className="mt-3 h-3 w-24 rounded bg-skeleton" />
                <div className="mt-2 h-4 w-5/6 rounded bg-skeleton" />
                <div className="mt-2 h-3 w-full rounded bg-skeleton" />
                <div className="mt-1.5 h-3 w-2/3 rounded bg-skeleton" />
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !error && articles.length === 0 && (
          <div className="rounded-xl border border-line-subtle bg-surface-subtle p-6 text-center">
            <p className="text-sm font-medium text-fg">
              No articles found for this topic right now.
            </p>
            <p className="mt-1 text-xs text-fg-muted">
              Try switching to another topic or click Refresh.
            </p>
          </div>
        )}

        {/* Article Grid */}
        {!isLoading && !error && articles.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {articles.map((article) => (
              <article
                key={article.id}
                className="flex flex-col overflow-hidden rounded-xl border border-line-subtle bg-surface-subtle transition hover:border-line-hover"
              >
                {article.image_url && (
                  <div className="h-40 w-full overflow-hidden border-b border-line-subtle bg-skeleton">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={article.image_url}
                      alt={article.title}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-subtle">
                    <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 font-medium capitalize text-fg">
                      {article.topic}
                    </span>
                    <span>
                      {article.reading_time_minutes} min read •{" "}
                      {formatPublishedDate(article.published_at)}
                    </span>
                  </div>

                  <h2 className="mt-3 text-base font-semibold leading-snug text-fg">
                    {article.title}
                  </h2>

                  {article.summary && (
                    <p className="mt-2 line-clamp-3 text-xs leading-5 text-fg-muted">
                      {article.summary}
                    </p>
                  )}

                  <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                    <button
                      type="button"
                      onClick={() => handleOpenArticle(article)}
                      className="rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
                    >
                      Read at {userDefaultLevel} Level
                    </button>
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-fg-muted underline underline-offset-4 hover:text-fg"
                    >
                      Original ↗
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
