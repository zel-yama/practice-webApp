"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ListeningClipPlayer } from "@/components/ListeningClipPlayer";
import { usePracticeUser } from "@/components/PracticeShell";
import { YouGlishWidget } from "@/components/YouGlishWidget";
import { API_URL, apiFetch } from "@/lib/api";
import {
  ACCENT_OPTIONS,
  formatAccentLabel,
  type AccentFilter,
  type ListeningSearchResponse,
} from "@/lib/listening";
import { type SavedWord, type SavedWordListResponse } from "@/lib/words";

const SAMPLE_WORDS = [
  "comfortable",
  "environment",
  "conversation",
  "procrastinator",
  "creativity",
  "motivation",
];

function speakWithBrowserVoice(
  word: string,
  accent: AccentFilter,
  rate: number
): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }

  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) {
    return false;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.rate = rate;
  utterance.lang =
    accent === "uk" ? "en-GB" : accent === "au" ? "en-AU" : "en-US";
  window.speechSynthesis.speak(utterance);
  return true;
}

export default function ListeningPage() {
  const { token } = usePracticeUser();
  const tokenRef = useRef(token);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);

  const [wordInput, setWordInput] = useState("");
  const [accent, setAccent] = useState<AccentFilter>("all");
  const [savedWords, setSavedWords] = useState<SavedWord[]>([]);
  const [isLoadingWords, setIsLoadingWords] = useState(true);

  const [result, setResult] = useState<ListeningSearchResponse | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [audioMessage, setAudioMessage] = useState<string | null>(null);
  const [showYouGlish, setShowYouGlish] = useState(false);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // Load up to 12 saved words from the user's Word Buffer for one-click pronunciation search.
  useEffect(() => {
    const activeToken = tokenRef.current;
    if (!activeToken) {
      setIsLoadingWords(false);
      return;
    }

    let cancelled = false;
    apiFetch<SavedWordListResponse>("/api/words?page=1&page_size=12", {
      headers: { Authorization: `Bearer ${activeToken}` },
    })
      .then((data) => {
        if (!cancelled) {
          setSavedWords(data.items);
        }
      })
      .catch(() => {
        // Non-blocking: sample words are shown if saved words fail to load.
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingWords(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Stop any playing audio and release Blob URLs when leaving the page.
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      if (audioObjectUrlRef.current) {
        URL.revokeObjectURL(audioObjectUrlRef.current);
        audioObjectUrlRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const runSearch = useCallback(
    async (rawWord: string, selectedAccent: AccentFilter) => {
      const cleaned = rawWord.trim();
      if (!cleaned) {
        setSearchError("Please type an English word or phrase first.");
        return;
      }

      const activeToken = tokenRef.current;
      if (!activeToken) {
        setSearchError("Please sign in again to search pronunciations.");
        return;
      }

      setIsSearching(true);
      setSearchError(null);
      setAudioMessage(null);

      try {
        const params = new URLSearchParams({
          word: cleaned,
          accent: selectedAccent,
          limit: "10",
        });
        const data = await apiFetch<ListeningSearchResponse>(
          `/api/listening/search?${params.toString()}`,
          {
            headers: { Authorization: `Bearer ${activeToken}` },
          }
        );
        setResult(data);
        // Automatically open YouGlish fallback only if our local index has 0 matching clips.
        setShowYouGlish(data.clips.length === 0);
      } catch (err) {
        setSearchError(
          err instanceof Error
            ? err.message
            : "Could not search listening clips right now."
        );
      } finally {
        setIsSearching(false);
      }
    },
    []
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runSearch(wordInput, accent);
  }

  function handleQuickPick(word: string) {
    setWordInput(word);
    void runSearch(word, accent);
  }

  function handleAccentChange(nextAccent: AccentFilter) {
    setAccent(nextAccent);
    if (result?.query) {
      void runSearch(result.query, nextAccent);
    }
  }

  async function handlePlayAudio(
    audioUrl: string | null,
    rate: number,
    word: string
  ) {
    setAudioMessage(null);
    audioRef.current?.pause();
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }

    if (audioUrl) {
      try {
        let playableUrl = audioUrl;

        // Authenticated backend MP3 endpoint: fetch with JWT and play via a Blob URL.
        if (audioUrl.startsWith("/api/")) {
          const activeToken = tokenRef.current;
          if (!activeToken) {
            setAudioMessage("Please sign in again to play pronunciation audio.");
            return;
          }
          const response = await fetch(`${API_URL}${audioUrl}`, {
            headers: { Authorization: `Bearer ${activeToken}` },
          });
          if (!response.ok) {
            throw new Error(`Audio request failed (${response.status})`);
          }
          const blob = await response.blob();
          playableUrl = URL.createObjectURL(blob);
          audioObjectUrlRef.current = playableUrl;
        }

        const audio = new Audio(playableUrl);
        audio.playbackRate = rate;
        audioRef.current = audio;
        await audio.play();
        return;
      } catch {
        const spoke = speakWithBrowserVoice(word, accent, rate);
        if (!spoke) {
          setAudioMessage(
            "Could not play audio. Check your browser sound permissions or try again."
          );
        }
        return;
      }
    }

    const spoke = speakWithBrowserVoice(word, accent, rate);
    if (!spoke) {
      setAudioMessage(
        "No pronunciation audio available and your browser has no speech voices installed."
      );
    }
  }

  const quickWords =
    savedWords.length > 0 ? savedWords.map((item) => item.word) : SAMPLE_WORDS;

  return (
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-fg-subtle">
            Skill 04 • Listening
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-fg">
            Listening Practice
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Search any English word to hear dictionary audio and real speakers
            pronouncing it in context.
          </p>
        </div>
        <span className="rounded-full border border-line bg-surface-muted px-3 py-1 text-xs font-medium text-fg-secondary">
          Hybrid Audio + Video Clips
        </span>
      </div>

      {/* Search Form & Filters */}
      <div className="mt-6 space-y-4 border-t border-line-subtle pt-6">
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <input
            type="text"
            value={wordInput}
            onChange={(event) => setWordInput(event.target.value)}
            maxLength={60}
            placeholder="Search an English word or phrase (e.g. comfortable)..."
            className="w-full rounded-lg border border-line bg-input px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-faint focus:border-line-strong focus:outline-none"
          />
          <button
            type="submit"
            disabled={isSearching || !wordInput.trim()}
            className="shrink-0 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-disabled disabled:text-disabled-fg"
          >
            {isSearching ? "Searching..." : "Listen & Search"}
          </button>
        </form>

        {/* Accent Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-fg-subtle">Accent:</span>
          {ACCENT_OPTIONS.map((option) => {
            const isActive = accent === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleAccentChange(option.value)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  isActive
                    ? "border-accent bg-accent text-accent-fg"
                    : "border-line bg-surface-subtle text-fg-secondary hover:border-line-hover hover:text-fg"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {/* Saved Words / Sample Quick Picks */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-fg-subtle">
            {savedWords.length > 0
              ? "From your Word Buffer:"
              : isLoadingWords
                ? "Loading your words..."
                : "Try a word:"}
          </span>
          {quickWords.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => handleQuickPick(sample)}
              className="rounded-full border border-line bg-surface-subtle px-3 py-1 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
            >
              {sample}
            </button>
          ))}
        </div>

        {/* Error Banner */}
        {searchError && (
          <div className="rounded-xl border border-danger-line bg-danger-subtle px-4 py-3 text-sm text-danger-fg-strong">
            {searchError}
          </div>
        )}

        {/* Initial Empty State */}
        {!result && !isSearching && !searchError && (
          <div className="rounded-xl border border-line-subtle bg-surface-subtle p-6 text-center">
            <p className="text-sm font-medium text-fg">
              Type a word above or tap one of your saved words to start listening
            </p>
            <p className="mt-1 text-xs text-fg-muted">
              You will get instant audio pronunciation plus real YouTube clips
              jumped to the exact sentence.
            </p>
          </div>
        )}

        {/* Search Results */}
        {result && (
          <div className="space-y-5 pt-2">
            {/* 1. Dictionary Pronunciation Card */}
            <div className="rounded-xl border border-line bg-surface-subtle p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <h2 className="text-xl font-semibold text-fg">
                      {result.pronunciation.word}
                    </h2>
                    {result.pronunciation.phonetic && (
                      <span className="font-mono text-sm text-fg-muted">
                        {result.pronunciation.phonetic}
                      </span>
                    )}
                    {result.pronunciation.part_of_speech && (
                      <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs text-fg-secondary">
                        {result.pronunciation.part_of_speech}
                      </span>
                    )}
                  </div>
                  {result.pronunciation.definition && (
                    <p className="mt-2 max-w-2xl text-sm text-fg-secondary">
                      {result.pronunciation.definition}
                    </p>
                  )}
                </div>

                {/* Audio Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handlePlayAudio(
                        result.pronunciation.audio_url,
                        1,
                        result.pronunciation.word
                      )
                    }
                    className="rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
                  >
                    ▶ Listen (1.0x)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePlayAudio(
                        result.pronunciation.audio_url,
                        0.75,
                        result.pronunciation.word
                      )
                    }
                    className="rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
                  >
                    🐢 Slow (0.75x)
                  </button>
                </div>
              </div>

              {/* Extra accent audio tracks when available */}
              {result.pronunciation.audios.length > 1 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line-subtle pt-3">
                  <span className="text-xs text-fg-subtle">
                    Available recordings:
                  </span>
                  {result.pronunciation.audios.map((audioItem, idx) => (
                    <button
                      key={`${audioItem.audio_url}-${idx}`}
                      type="button"
                      onClick={() =>
                        handlePlayAudio(
                          audioItem.audio_url,
                          1,
                          result.pronunciation.word
                        )
                      }
                      className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
                    >
                      ▶ {formatAccentLabel(audioItem.accent)}
                    </button>
                  ))}
                </div>
              )}

              {audioMessage && (
                <p className="mt-2 text-xs text-warning-fg">{audioMessage}</p>
              )}
            </div>

            {/* 2. Local Mini-YouGlish Clips */}
            {result.clips.length > 0 ? (
              <div className="space-y-3">
                <ListeningClipPlayer
                  key={`${result.query}-${result.accent}`}
                  clips={result.clips}
                  totalClips={result.total_clips}
                  query={result.query}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle px-4 py-3">
                  <p className="text-xs text-fg-muted">
                    Want even more speakers saying &quot;{result.query}&quot;?
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowYouGlish((prev) => !prev)}
                    className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
                  >
                    {showYouGlish
                      ? "Hide YouGlish Fallback"
                      : "More Clips on YouGlish"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-line-subtle bg-surface-subtle p-4 text-sm text-fg-muted">
                {result.indexed_video_count === 0 ? (
                  <p>
                    No local videos are indexed yet. Run{" "}
                    <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs text-fg">
                      make seed-listening
                    </code>{" "}
                    to index starter YouTube talks — using YouGlish fallback
                    below in the meantime.
                  </p>
                ) : (
                  <p>
                    No matching clips found in your {result.indexed_video_count}{" "}
                    indexed local videos for &quot;{result.query}&quot;
                    {accent !== "all"
                      ? ` (${formatAccentLabel(accent)} accent)`
                      : ""}
                    . Using YouGlish fallback below.
                  </p>
                )}
              </div>
            )}

            {/* 3. On-Demand YouGlish Widget Fallback */}
            {showYouGlish && (
              <YouGlishWidget
                key={`${result.query}-${accent}`}
                word={result.query}
                accent={accent}
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}
