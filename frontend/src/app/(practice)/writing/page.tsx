"use client";

import { useState } from "react";

export default function WritingPage() {
  const [note, setNote] = useState("");

  const wordCount = note.trim() ? note.trim().split(/\s+/).length : 0;

  return (
    <section className="rounded-2xl border border-neutral-300 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-neutral-500">
            Skill 03 • Writing
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-black">
            Writing Practice
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Write a short daily note and get AI feedback to fix sentence syntax
            and grammar.
          </p>
        </div>
        <span className="rounded-full border border-neutral-300 bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700">
          AI Syntax Fix
        </span>
      </div>

      <div className="mt-6 space-y-4 border-t border-neutral-200 pt-6">
        <div>
          <label
            htmlFor="daily-note"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-neutral-600"
          >
            Daily Note
          </label>
          <textarea
            id="daily-note"
            rows={6}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Write a few sentences about your day. AI will check your sentence syntax and suggest cleaner phrasing..."
            className="w-full rounded-xl border border-neutral-300 bg-white p-3.5 text-sm text-black placeholder:text-neutral-400 focus:border-black focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-neutral-500">
            {wordCount} {wordCount === 1 ? "word" : "words"}
          </span>
          <button
            type="button"
            disabled
            className="rounded-lg bg-neutral-300 px-5 py-2.5 text-sm font-medium text-neutral-700"
          >
            Fix Syntax with AI (API Coming Soon)
          </button>
        </div>
      </div>
    </section>
  );
}
