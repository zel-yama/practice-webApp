"use client";

import { useEffect, useRef, useState } from "react";
import { usePracticeUser } from "@/components/PracticeShell";
import { apiFetch } from "@/lib/api";

type NewsArticle = {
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

type NewsFeedResponse = {
  topic: string;
  interests: string[];
  english_level: string;
  articles: NewsArticle[];
  cached: boolean;
};

function formatPublishedDate(value: string | null): string {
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

function splitIntoParagraphs(text: string): string[] {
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

export default function ReadingPage() {
  const { user, token } = usePracticeUser();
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

  // Keep latest JWT in a ref so background token refreshes do not reload the news feed.
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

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

  if (activeArticle) {
    const paragraphs = splitIntoParagraphs(activeArticle.content);

    return (
      <article className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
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
              {activeArticle.reading_time_minutes} min read
            </span>
            <span className="rounded-full border border-line bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-fg-secondary">
              CEFR {user.english_level}
            </span>
          </div>
        </div>

        <header className="mt-6">
          <h1 className="text-2xl font-semibold leading-snug tracking-tight text-fg sm:text-3xl">
            {activeArticle.title}
          </h1>
          <p className="mt-2 text-xs text-fg-subtle">
            {activeArticle.source} •{" "}
            {formatPublishedDate(activeArticle.published_at)}
          </p>
          {activeArticle.summary && (
            <p className="mt-4 rounded-xl border border-line-subtle bg-surface-subtle p-4 text-sm leading-6 text-fg-secondary">
              {activeArticle.summary}
            </p>
          )}
        </header>

        {activeArticle.image_url && (
          <div className="mt-6 overflow-hidden rounded-xl border border-line-subtle bg-surface-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeArticle.image_url}
              alt={activeArticle.title}
              loading="lazy"
              className="max-h-80 w-full object-cover"
            />
          </div>
        )}

        <div className="mt-6 space-y-4 text-[15px] leading-8 text-fg-secondary">
          {paragraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>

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
            Real English articles matched to the interests you picked at
            sign-up (CEFR {user.english_level}).
          </p>
        </div>

        <div className="flex items-center gap-2">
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
              <p className="mt-0.5 text-xs text-fg-secondary">
                {error}
              </p>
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
                      onClick={() => setActiveArticle(article)}
                      className="rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
                    >
                      Read Article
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
