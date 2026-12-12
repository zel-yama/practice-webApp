"use client";

import { useEffect, useId, useRef, useState } from "react";
import { type AccentFilter } from "@/lib/listening";

type YouGlishEvent = {
  totalResult?: number;
  trackNumber?: number;
  code?: number;
};

type YouGlishWidgetInstance = {
  fetch: (query: string, lang: string, accent?: string) => void;
  next: () => void;
  prev: () => void;
  replay: () => void;
  close?: () => void;
};

type YouGlishGlobal = {
  Widget: new (
    containerId: string,
    options: {
      width?: number;
      components?: number;
      events?: {
        onFetchDone?: (event: YouGlishEvent) => void;
        onVideoChange?: (event: YouGlishEvent) => void;
        onError?: (event: YouGlishEvent) => void;
      };
    }
  ) => YouGlishWidgetInstance;
};

declare global {
  interface Window {
    YG?: YouGlishGlobal;
    onYouglishAPIReady?: () => void;
  }
}

const YOUGLISH_SCRIPT_SRC = "https://youglish.com/public/emb/widget.js";

function mapAccentForYouGlish(accent: AccentFilter): string | undefined {
  if (accent === "us") return "us";
  if (accent === "uk") return "uk";
  if (accent === "au") return "aus";
  return undefined;
}

function buildYouGlishExternalUrl(word: string, accent: AccentFilter): string {
  const encoded = encodeURIComponent(word.trim());
  const accentSuffix =
    accent === "us" ? "/us" : accent === "uk" ? "/uk" : accent === "au" ? "/aus" : "";
  return `https://youglish.com/pronounce/${encoded}/english${accentSuffix}`;
}

let scriptLoadPromise: Promise<void> | null = null;

function loadYouGlishScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser environment required."));
  }
  if (window.YG?.Widget) {
    return Promise.resolve();
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const previousReady = window.onYouglishAPIReady;
    window.onYouglishAPIReady = () => {
      previousReady?.();
      resolve();
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${YOUGLISH_SCRIPT_SRC}"]`
    );
    if (existingScript) {
      if (window.YG?.Widget) {
        resolve();
      }
      return;
    }

    const script = document.createElement("script");
    script.src = YOUGLISH_SCRIPT_SRC;
    script.async = true;
    script.charset = "utf-8";
    script.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error("Could not load the YouGlish widget script."));
    };
    document.body.appendChild(script);
  });

  return scriptLoadPromise;
}

type YouGlishWidgetProps = {
  word: string;
  accent: AccentFilter;
};

export function YouGlishWidget({ word, accent }: YouGlishWidgetProps) {
  const rawId = useId();
  const containerId = `youglish-widget-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const widgetRef = useRef<YouGlishWidgetInstance | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [trackInfo, setTrackInfo] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });

  useEffect(() => {
    let cancelled = false;
    const cleanedWord = word.trim();
    if (!cleanedWord) {
      return;
    }

    loadYouGlishScript()
      .then(() => {
        if (cancelled || !window.YG?.Widget) {
          return;
        }

        const container = document.getElementById(containerId);
        if (!container) {
          return;
        }

        // Recreate cleanly when word or accent changes.
        if (widgetRef.current?.close) {
          try {
            widgetRef.current.close();
          } catch {
            // Ignore cleanup errors from third-party widget.
          }
        }
        container.innerHTML = "";

        const widget = new window.YG.Widget(containerId, {
          width: 640,
          components: 9, // Caption + search controls
          events: {
            onFetchDone: (event) => {
              if (cancelled) return;
              const total = event.totalResult ?? 0;
              if (total === 0) {
                setStatus("empty");
                setStatusMessage(`YouGlish found no clips for "${cleanedWord}".`);
              } else {
                setStatus("ready");
                setTrackInfo({ current: 1, total });
              }
            },
            onVideoChange: (event) => {
              if (cancelled) return;
              setTrackInfo((prev) => ({
                current: event.trackNumber ?? prev.current,
                total: prev.total,
              }));
            },
            onError: () => {
              if (cancelled) return;
              setStatus("error");
              setStatusMessage(
                "YouGlish widget reached its daily limit or could not load right now."
              );
            },
          },
        });

        widgetRef.current = widget;
        widget.fetch(cleanedWord, "english", mapAccentForYouGlish(accent));
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus("error");
        setStatusMessage(
          err instanceof Error
            ? err.message
            : "Could not load YouGlish right now."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [word, accent, containerId]);

  const externalUrl = buildYouGlishExternalUrl(word, accent);

  return (
    <div className="space-y-3 rounded-xl border border-line-subtle bg-surface-subtle p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
            YouGlish Fallback Player
          </p>
          <p className="mt-0.5 text-xs text-fg-muted">
            {status === "ready" && trackInfo.total > 0
              ? `Clip ${trackInfo.current} of ${trackInfo.total.toLocaleString()} for "${word}"`
              : `Searching YouGlish for "${word}"`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {status === "ready" && (
            <>
              <button
                type="button"
                onClick={() => widgetRef.current?.prev()}
                className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
              >
                Prev
              </button>
              <button
                type="button"
                onClick={() => widgetRef.current?.replay()}
                className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
              >
                Replay
              </button>
              <button
                type="button"
                onClick={() => widgetRef.current?.next()}
                className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
              >
                Next
              </button>
            </>
          )}
          <a
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
          >
            Open on YouGlish ↗
          </a>
        </div>
      </div>

      {status === "loading" && (
        <p className="text-xs text-fg-subtle">Loading YouGlish widget...</p>
      )}

      {(status === "empty" || status === "error") && statusMessage && (
        <div className="rounded-lg border border-warning-line bg-warning-subtle px-3.5 py-2.5 text-xs text-warning-fg">
          {statusMessage} You can still open{" "}
          <a
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            YouGlish in a new tab
          </a>{" "}
          or use the audio pronunciation above.
        </div>
      )}

      <div className="flex justify-center overflow-x-auto rounded-lg bg-white p-2">
        <div id={containerId} className="min-h-[320px] w-full max-w-[640px]" />
      </div>
    </div>
  );
}
