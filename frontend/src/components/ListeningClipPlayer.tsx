"use client";

import { useEffect, useRef, useState } from "react";
import {
  formatAccentLabel,
  formatTimestamp,
  type ListeningClip,
} from "@/lib/listening";

type YTPlayerInstance = {
  loadVideoById: (options: { videoId: string; startSeconds: number }) => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  playVideo: () => void;
  setPlaybackRate: (rate: number) => void;
  destroy: () => void;
};

type YTNamespace = {
  Player: new (
    element: string | HTMLElement,
    options: {
      width?: string | number;
      height?: string | number;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YOUTUBE_API_SRC = "https://www.youtube.com/iframe_api";
let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser environment required."));
  }
  if (window.YT?.Player) {
    return Promise.resolve();
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<void>((resolve, reject) => {
    let settled = false;
    let pollTimer: number | null = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
      }
      resolve();
    };

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
      }
      ytApiPromise = null;
      reject(new Error(message));
    };

    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      finish();
    };

    // Poll briefly in case another widget (like YouGlish) already loaded or overwrote onYouTubeIframeAPIReady.
    let attempts = 0;
    pollTimer = window.setInterval(() => {
      if (window.YT?.Player) {
        finish();
        return;
      }
      attempts += 1;
      if (attempts >= 100) {
        fail("Timed out loading the YouTube player. Check your connection or ad blocker.");
      }
    }, 100);

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${YOUTUBE_API_SRC}"]`
    );
    if (existing) {
      if (window.YT?.Player) {
        finish();
      }
      return;
    }

    const script = document.createElement("script");
    script.src = YOUTUBE_API_SRC;
    script.async = true;
    script.onerror = () => {
      fail("Failed to load YouTube IFrame API.");
    };
    document.body.appendChild(script);
  });

  return ytApiPromise;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlightedCaption(text: string, query: string) {
  const cleaned = query.trim();
  if (!cleaned) {
    return text;
  }

  const regex = new RegExp(`(${escapeRegExp(cleaned)})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, index) =>
    part.toLowerCase() === cleaned.toLowerCase() ? (
      <mark
        key={index}
        className="rounded bg-accent px-1 py-0.5 font-semibold text-accent-fg"
      >
        {part}
      </mark>
    ) : (
      <span key={index}>{part}</span>
    )
  );
}

type ListeningClipPlayerProps = {
  clips: ListeningClip[];
  totalClips: number;
  query: string;
};

export function ListeningClipPlayer({
  clips,
  totalClips,
  query,
}: ListeningClipPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const isPlayerReadyRef = useRef(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<0.75 | 1>(1);
  const playbackRateRef = useRef<0.75 | 1>(1);
  const [hideCaptions, setHideCaptions] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
  }, [playbackRate]);

  const safeIndex = Math.min(currentIndex, Math.max(0, clips.length - 1));
  const activeClip = clips[safeIndex];
  const activeClipRef = useRef<ListeningClip | undefined>(activeClip);

  useEffect(() => {
    activeClipRef.current = activeClip;
  }, [activeClip]);

  // Create the YouTube player inside an imperative mount node so React Strict Mode never conflicts with YT's iframe replacement.
  useEffect(() => {
    const initialClip = activeClipRef.current;
    const container = containerRef.current;
    if (!initialClip || !container) {
      return;
    }

    let cancelled = false;

    loadYouTubeIframeApi()
      .then(() => {
        if (cancelled || !window.YT?.Player || !containerRef.current) {
          return;
        }

        containerRef.current.innerHTML = "";
        const mountNode = document.createElement("div");
        mountNode.style.width = "100%";
        mountNode.style.height = "100%";
        containerRef.current.appendChild(mountNode);

        const clipToLoad = activeClipRef.current ?? initialClip;
        playerRef.current = new window.YT.Player(mountNode, {
          width: "100%",
          height: "100%",
          videoId: clipToLoad.youtube_id,
          playerVars: {
            start: Math.floor(clipToLoad.start_seconds),
            rel: 0,
            modestbranding: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              isPlayerReadyRef.current = true;
              setPlayerError(null);
              event.target.setPlaybackRate(playbackRateRef.current);
              const latestClip = activeClipRef.current;
              if (latestClip && latestClip.segment_id !== clipToLoad.segment_id) {
                event.target.loadVideoById({
                  videoId: latestClip.youtube_id,
                  startSeconds: latestClip.start_seconds,
                });
              }
            },
            onError: (event) => {
              if (cancelled) return;
              setPlayerError(
                `YouTube player could not play this clip (error code ${event.data}). Try "Next Clip" or "Watch on YouTube".`
              );
            },
          },
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setPlayerError(
          err instanceof Error ? err.message : "Could not load YouTube player."
        );
      });

    return () => {
      cancelled = true;
      isPlayerReadyRef.current = false;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // Ignore teardown errors.
        }
        playerRef.current = null;
      }
      if (containerRef.current) {
        containerRef.current.innerHTML = "";
      }
    };
  }, []);

  // Load and seek to the selected clip whenever the active clip changes (without restarting on speed toggle).
  useEffect(() => {
    if (!activeClip || !playerRef.current || !isPlayerReadyRef.current) {
      return;
    }
    setPlayerError(null);
    playerRef.current.loadVideoById({
      videoId: activeClip.youtube_id,
      startSeconds: activeClip.start_seconds,
    });
    playerRef.current.setPlaybackRate(playbackRateRef.current);
  }, [activeClip]);

  if (!activeClip) {
    return null;
  }

  function handleReplay() {
    if (!playerRef.current || !isPlayerReadyRef.current) {
      return;
    }
    playerRef.current.seekTo(activeClip.start_seconds, true);
    playerRef.current.setPlaybackRate(playbackRate);
    playerRef.current.playVideo();
  }

  function handleToggleSpeed() {
    const nextRate: 0.75 | 1 = playbackRate === 1 ? 0.75 : 1;
    setPlaybackRate(nextRate);
    if (playerRef.current && isPlayerReadyRef.current) {
      playerRef.current.setPlaybackRate(nextRate);
    }
  }

  function handlePrev() {
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : clips.length - 1));
  }

  function handleNext() {
    setCurrentIndex((prev) => (prev + 1 < clips.length ? prev + 1 : 0));
  }

  return (
    <div className="space-y-4 rounded-xl border border-line-subtle bg-surface-subtle p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
              Clip {safeIndex + 1} of {clips.length}
              {totalClips > clips.length ? ` (${totalClips} total matches)` : ""}
            </span>
            <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-fg-secondary">
              {formatAccentLabel(activeClip.accent)}
            </span>
            <span className="text-xs text-fg-subtle">
              at {formatTimestamp(activeClip.exact_start_seconds)}
            </span>
          </div>
          <h3 className="mt-1 text-sm font-semibold text-fg">
            {activeClip.video_title}
          </h3>
          {activeClip.channel_name && (
            <p className="text-xs text-fg-muted">{activeClip.channel_name}</p>
          )}
        </div>

        <a
          href={`https://www.youtube.com/watch?v=${activeClip.youtube_id}&t=${Math.floor(activeClip.exact_start_seconds)}s`}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
        >
          Watch on YouTube ↗
        </a>
      </div>

      {playerError && (
        <div className="rounded-lg border border-danger-line bg-danger-subtle px-3.5 py-2.5 text-xs text-danger-fg-strong">
          {playerError}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-line bg-black">
        <div className="aspect-video w-full">
          <div ref={containerRef} className="h-full w-full" />
        </div>
      </div>

      {/* Player Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            disabled={clips.length <= 1}
            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
          >
            ← Prev Clip
          </button>
          <button
            type="button"
            onClick={handleReplay}
            className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
          >
            ↻ Replay Sentence
          </button>
          <button
            type="button"
            onClick={handleNext}
            disabled={clips.length <= 1}
            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next Clip →
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleSpeed}
            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
          >
            Speed: {playbackRate === 1 ? "1.0x" : "0.75x (Slow)"}
          </button>
          <button
            type="button"
            onClick={() => setHideCaptions((prev) => !prev)}
            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
          >
            {hideCaptions ? "Show Caption" : "Hide Caption"}
          </button>
        </div>
      </div>

      {/* Caption Context Box */}
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
            Spoken Caption
          </span>
          {hideCaptions && (
            <span className="text-[11px] text-fg-subtle">
              Listening test mode — click &quot;Show Caption&quot; to check
            </span>
          )}
        </div>

        <div
          className={`mt-2 space-y-1.5 text-sm leading-relaxed transition ${
            hideCaptions ? "select-none blur-sm" : ""
          }`}
        >
          {activeClip.context_before && (
            <p className="text-fg-subtle">{activeClip.context_before}</p>
          )}
          <p className="text-base font-medium text-fg">
            {renderHighlightedCaption(activeClip.text, query)}
          </p>
          {activeClip.context_after && (
            <p className="text-fg-subtle">{activeClip.context_after}</p>
          )}
        </div>
      </div>
    </div>
  );
}
