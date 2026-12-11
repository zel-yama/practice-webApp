"use client";

import { useState } from "react";

const SAMPLE_WORDS = ["comfortable", "pronunciation", "schedule", "environment"];

export default function ListeningPage() {
  const [word, setWord] = useState("");

  return (
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-fg-subtle">
            Skill 04 • Listening
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-fg">
            Listening Practice
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Look up any word to hear how real speakers pronounce it in natural
            contexts.
          </p>
        </div>
        <span className="rounded-full border border-line bg-surface-muted px-3 py-1 text-xs font-medium text-fg-secondary">
          Pronunciation API
        </span>
      </div>

      <div className="mt-6 space-y-4 border-t border-line-subtle pt-6">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={word}
            onChange={(event) => setWord(event.target.value)}
            placeholder="Search an English word (e.g. comfortable)..."
            className="w-full rounded-lg border border-line bg-input px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-faint focus:border-line-strong focus:outline-none"
          />
          <button
            type="button"
            disabled
            className="shrink-0 rounded-lg bg-disabled px-5 py-2.5 text-sm font-medium text-disabled-fg"
          >
            Search (API Coming Soon)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-fg-subtle">
            Try a word:
          </span>
          {SAMPLE_WORDS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setWord(sample)}
              className="rounded-full border border-line bg-surface-subtle px-3 py-1 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
            >
              {sample}
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-line-subtle bg-surface-subtle p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
            {word.trim() ? `Selected Word: ${word.trim()}` : "Pronunciation Clips"}
          </p>
          <p className="mt-2 text-sm text-fg-muted">
            Real-world video and audio pronunciation clips (such as YouGlish)
            will load here once connected.
          </p>
        </div>
      </div>
    </section>
  );
}
