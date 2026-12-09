"use client";

import { useState } from "react";

const SAMPLE_WORDS = ["comfortable", "pronunciation", "schedule", "environment"];

export default function ListeningPage() {
  const [word, setWord] = useState("");

  return (
    <section className="rounded-2xl border border-neutral-300 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-neutral-500">
            Skill 04 • Listening
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-black">
            Listening Practice
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Look up any word to hear how real speakers pronounce it in natural
            contexts.
          </p>
        </div>
        <span className="rounded-full border border-neutral-300 bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700">
          Pronunciation API
        </span>
      </div>

      <div className="mt-6 space-y-4 border-t border-neutral-200 pt-6">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={word}
            onChange={(event) => setWord(event.target.value)}
            placeholder="Search an English word (e.g. comfortable)..."
            className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-400 focus:border-black focus:outline-none"
          />
          <button
            type="button"
            disabled
            className="shrink-0 rounded-lg bg-neutral-300 px-5 py-2.5 text-sm font-medium text-neutral-700"
          >
            Search (API Coming Soon)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-neutral-500">Try a word:</span>
          {SAMPLE_WORDS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setWord(sample)}
              className="rounded-full border border-neutral-300 bg-neutral-50 px-3 py-1 text-xs font-medium text-neutral-700 transition hover:border-black hover:text-black"
            >
              {sample}
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            {word.trim() ? `Selected Word: ${word.trim()}` : "Pronunciation Clips"}
          </p>
          <p className="mt-2 text-sm text-neutral-600">
            Real-world video and audio pronunciation clips (such as YouGlish)
            will load here once connected.
          </p>
        </div>
      </div>
    </section>
  );
}
