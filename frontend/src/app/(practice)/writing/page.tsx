"use client";

import { useState } from "react";

export default function WritingPage() {
  const [note, setNote] = useState("");

  const wordCount = note.trim() ? note.trim().split(/\s+/).length : 0;

  return (
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-fg-subtle">
            Skill 03 • Writing
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-fg">
            Writing Practice
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Write a short daily note and get AI feedback to fix sentence syntax
            and grammar.
          </p>
        </div>
        <span className="rounded-full border border-line bg-surface-muted px-3 py-1 text-xs font-medium text-fg-secondary">
          AI Syntax Fix
        </span>
      </div>

      <div className="mt-6 space-y-4 border-t border-line-subtle pt-6">
        <div>
          <label
            htmlFor="daily-note"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-fg-muted"
          >
            Daily Note
          </label>
          <textarea
            id="daily-note"
            rows={6}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Write a few sentences about your day. AI will check your sentence syntax and suggest cleaner phrasing..."
            className="w-full rounded-xl border border-line bg-input p-3.5 text-sm text-fg placeholder:text-fg-faint focus:border-line-strong focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-fg-subtle">
            {wordCount} {wordCount === 1 ? "word" : "words"}
          </span>
          <button
            type="button"
            disabled
            className="rounded-lg bg-disabled px-5 py-2.5 text-sm font-medium text-disabled-fg"
          >
            Fix Syntax with AI (API Coming Soon)
          </button>
        </div>
      </div>
    </section>
  );
}
