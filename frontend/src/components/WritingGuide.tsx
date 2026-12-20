"use client";

import {
  WRITING_STARTER_PROMPTS,
  type WritingStarterPrompt,
} from "@/lib/writing";

type WritingGuideProps = {
  isOpen: boolean;
  onToggle: () => void;
  onPickPrompt: (prompt: WritingStarterPrompt) => void;
};

const GUIDE_STEPS = [
  {
    step: "01",
    title: "Create 1 Card per Day",
    description:
      "Choose today or any past day, add a short title, and build your personal daily writing journal.",
  },
  {
    step: "02",
    title: "Write Naturally (3–5 Sentences)",
    description:
      "Describe real moments from your day without worrying about perfection. Making mistakes is how you spot patterns.",
  },
  {
    step: "03",
    title: "Learn 1 Micro-Lesson at a Time",
    description:
      "Under your paragraph, step through one bite-sized syntax lesson at a time — why it was wrong, the rule, and the clean version.",
  },
] as const;

export default function WritingGuide({
  isOpen,
  onToggle,
  onPickPrompt,
}: WritingGuideProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <section
      aria-label="Daily writing guide"
      className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-fg-subtle">
            Quick Guide
          </p>
          <h2 className="mt-0.5 text-base font-semibold text-fg">
            How to Practice Writing Without Feeling Overwhelmed
          </h2>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="rounded-lg border border-line bg-surface-subtle px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
        >
          Hide Guide
        </button>
      </div>

      {/* 3-Step Workflow Cards */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {GUIDE_STEPS.map((item) => (
          <div
            key={item.step}
            className="rounded-xl border border-line-subtle bg-surface-subtle p-3.5"
          >
            <span className="text-[11px] font-semibold tracking-widest text-fg-faint">
              STEP {item.step}
            </span>
            <h3 className="mt-1 text-sm font-semibold text-fg">{item.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-fg-muted">
              {item.description}
            </p>
          </div>
        ))}
      </div>

      {/* Quick Starter Prompts */}
      <div className="mt-4 border-t border-line-subtle pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-fg-secondary">
            Not sure what to write? Click a starter prompt to begin today&apos;s card:
          </p>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {WRITING_STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt.id}
              type="button"
              onClick={() => onPickPrompt(prompt)}
              className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-strong hover:bg-surface-muted hover:text-fg"
            >
              + {prompt.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
