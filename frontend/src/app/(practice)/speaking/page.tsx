"use client";

import { useState } from "react";
import { usePracticeUser } from "@/components/PracticeShell";

export default function SpeakingPage() {
  const { user } = usePracticeUser();
  const [message, setMessage] = useState("");

  return (
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-fg-subtle">
            Skill 02 • Speaking
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-fg">
            Speaking Practice
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Have a relaxed conversation with an AI partner tailored to your
            English level.
          </p>
        </div>
        <span className="rounded-full border border-line bg-surface-muted px-3 py-1 text-xs font-medium text-fg-secondary">
          AI Conversation
        </span>
      </div>

      <div className="mt-6 space-y-4 border-t border-line-subtle pt-6">
        <div className="rounded-xl border border-line-subtle bg-surface-subtle p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
            AI Partner • Level {user.english_level}
          </p>
          <p className="mt-2 text-sm text-fg-secondary">
            &ldquo;Hi {user.first_name}! Tell me about something interesting you
            did or learned today.&rdquo;
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Type or prepare your reply..."
            className="w-full rounded-lg border border-line bg-input px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-faint focus:border-line-strong focus:outline-none"
          />
          <button
            type="button"
            disabled
            className="shrink-0 rounded-lg bg-disabled px-5 py-2.5 text-sm font-medium text-disabled-fg"
          >
            Send (API Coming Soon)
          </button>
        </div>
      </div>
    </section>
  );
}
