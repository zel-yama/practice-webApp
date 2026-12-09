"use client";

import { useState } from "react";

type PracticeModeId = "speaking" | "writing" | "listening" | "reading";

type PracticeMode = {
  id: PracticeModeId;
  label: string;
  title: string;
  summary: string;
  badge: string;
  preview: {
    promptLabel: string;
    promptText: string;
    resultLabel: string;
    resultText: string;
    footnote: string;
  };
};

const PRACTICE_MODES: PracticeMode[] = [
  {
    id: "speaking",
    label: "Speaking",
    title: "AI Conversation Partner",
    summary: "Chat naturally at your own pace with zero pressure.",
    badge: "AI Voice & Chat",
    preview: {
      promptLabel: "AI Partner",
      promptText:
        "\"Hey! What is something interesting you learned this week?\"",
      resultLabel: "Your Reply",
      resultText:
        "\"I started building my first Python web app and learned how APIs work.\"",
      footnote: "Gentle follow-up questions keep the conversation flowing.",
    },
  },
  {
    id: "writing",
    label: "Writing",
    title: "Daily Notes + AI Corrections",
    summary: "Write short daily thoughts and see clear, helpful improvements.",
    badge: "Instant Feedback",
    preview: {
      promptLabel: "Your Daily Note",
      promptText:
        "\"Today I go to the library for study and I feel very motivated.\"",
      resultLabel: "AI Suggestion",
      resultText:
        "\"Today I went to the library to study, and I felt very motivated.\"",
      footnote: "Simple explanations show why each change sounds more natural.",
    },
  },
  {
    id: "listening",
    label: "Listening",
    title: "Real-World Pronunciation",
    summary: "Hear how real speakers pronounce any word in context.",
    badge: "YouGlish API",
    preview: {
      promptLabel: "Word Search",
      promptText: "comfortable  —  /ˈkʌmf.tə.bəl/",
      resultLabel: "Real Clip Match",
      resultText:
        "\"...once you feel comfortable speaking out loud every day...\"",
      footnote: "Powered by free pronunciation clips from real videos.",
    },
  },
  {
    id: "reading",
    label: "News",
    title: "Interest-Based Reading",
    summary: "Practice reading with real articles tailored to topics you enjoy.",
    badge: "Live News API",
    preview: {
      promptLabel: "Selected Interests",
      promptText: "Technology  •  Science  •  Travel",
      resultLabel: "Recommended Read",
      resultText:
        "\"How Open-Source Tools Are Helping Students Build Real Projects\"",
      footnote: "Fresh real-world content instead of textbook paragraphs.",
    },
  },
];

export default function PracticePreview() {
  const [activeId, setActiveId] = useState<PracticeModeId>("speaking");

  const activeMode =
    PRACTICE_MODES.find((mode) => mode.id === activeId) ?? PRACTICE_MODES[0];

  return (
    <div className="rounded-2xl border border-neutral-300 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-neutral-500">
            Interactive Preview
          </p>
          <p className="mt-1 text-sm font-semibold text-black">
            How a daily session looks
          </p>
        </div>
        <span className="rounded-full border border-neutral-300 bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700">
          {activeMode.badge}
        </span>
      </div>

      {/* Mode selector tabs */}
      <div
        role="tablist"
        aria-label="Practice modes"
        className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {PRACTICE_MODES.map((mode) => {
          const isActive = mode.id === activeMode.id;
          return (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveId(mode.id)}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition ${
                isActive
                  ? "bg-black text-white"
                  : "border border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 hover:text-black"
              }`}
            >
              {mode.label}
            </button>
          );
        })}
      </div>

      {/* Active mode representation */}
      <div className="mt-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-black">
            {activeMode.title}
          </h3>PracticeShell.tsx         # Persistent sidebar + JWT auth check + user context
└── app/
    └── (practice)/               # Route Group: shares layout.tsx without changing URLs
        ├── layout.tsx            # Wraps all practice pages in <PracticeShell>
        ├── welcome/page.tsx      # /welcome   — Overview, profile summary, JWT inspector
        ├── reading/page.tsx      # /reading   — Reading Practice (News API + interest chips)
        ├── speaking/page.tsx     # /speaking  — Speaking Practice (AI conversation)
        ├── writing/page.tsx      # /writing   — Writing Practice (Daily notes + AI syntax fix)
        └── listening/page.tsx    # /listening — Listening Practice (Word pronunciation search)
          <p className="mt-1 text-sm text-neutral-600">{activeMode.summary}</p>
        </div>

        <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              {activeMode.preview.promptLabel}
            </p>
            <p className="mt-1 text-sm text-neutral-800">
              {activeMode.preview.promptText}
            </p>
          </div>

          <div className="border-t border-neutral-200 pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              {activeMode.preview.resultLabel}
            </p>
            <p className="mt-1 text-sm font-medium text-black">
              {activeMode.preview.resultText}
            </p>
          </div>
        </div>

        <p className="text-xs text-neutral-500">
          {activeMode.preview.footnote}
        </p>
      </div>
    </div>
  );
}
