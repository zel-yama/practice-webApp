"use client";

import Link from "next/link";
import { useState } from "react";
import { usePracticeUser } from "@/components/PracticeShell";

const SKILL_CARDS = [
  {
    href: "/words",
    number: "01",
    title: "Word Buffer",
    description:
      "Save new words with meanings and examples, organize them into categories, and review word cards.",
  },
  {
    href: "/reading",
    number: "02",
    title: "Reading",
    description:
      "Read real-world articles matched to the interests you picked at sign-up.",
  },
  {
    href: "/speaking",
    number: "03",
    title: "Speaking",
    description:
      "Have a relaxed conversation with an AI partner tailored to your English level.",
  },
  {
    href: "/writing",
    number: "04",
    title: "Writing",
    description:
      "Write a short daily note and get AI help to fix sentence syntax and grammar.",
  },
  {
    href: "/listening",
    number: "05",
    title: "Listening",
    description:
      "Look up any word to hear real native pronunciation in context.",
  },
];

export default function WelcomePage() {
  const { user, token, jwtPayload } = usePracticeUser();
  const [showTokenDetails, setShowTokenDetails] = useState(false);

  const expiresAtText = jwtPayload?.exp
    ? new Date(jwtPayload.exp * 1000).toLocaleString()
    : "Unknown";

  return (
    <div className="space-y-8">
      {/* Welcome Hero Card */}
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="inline-block rounded-full border border-line bg-surface-muted px-3 py-1 text-xs font-medium uppercase tracking-widest text-fg-secondary">
            Overview • JWT Authenticated
          </p>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-fg">
              Level {user.english_level}
            </span>
            <Link
              href="/profile"
              className="rounded-full border border-line bg-surface-subtle px-3 py-1 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
            >
              Profile &amp; Settings →
            </Link>
          </div>
        </div>

        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          Welcome, {user.first_name} {user.last_name}!
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-fg-muted">
          Pick any skill from the sidebar on the left—or choose a card below—to
          start practicing at your own pace.
        </p>

        {/* Profile Summary */}
        <div className="mt-6 grid gap-4 border-t border-line-subtle pt-6 sm:grid-cols-3">
          <div className="rounded-xl border border-line-subtle bg-surface-subtle p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-fg-subtle">
              Email
            </p>
            <p className="mt-1 truncate text-sm font-medium text-fg">
              {user.email}
            </p>
          </div>

          <div className="rounded-xl border border-line-subtle bg-surface-subtle p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-fg-subtle">
              English Level
            </p>
            <p className="mt-1 text-sm font-medium text-fg">
              CEFR {user.english_level}
            </p>
          </div>

          <div className="rounded-xl border border-line-subtle bg-surface-subtle p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-fg-subtle">
              News Interests
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {user.interests.length > 0 ? (
                user.interests.map((topic) => (
                  <span
                    key={topic}
                    className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-medium capitalize text-fg"
                  >
                    {topic}
                  </span>
                ))
              ) : (
                <span className="text-sm text-fg-subtle">
                  None selected
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Quick Skill Links */}
      <section>
        <h2 className="mb-4 text-lg font-semibold text-fg">
          Choose a Skill
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {SKILL_CARDS.map((card) => (
            <Link
              key={card.href}
              href={card.href}
              className="rounded-2xl border border-line bg-surface p-5 shadow-sm transition hover:border-line-hover"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold tracking-widest text-fg-faint">
                  {card.number}
                </span>
                <span className="text-xs font-medium text-fg-muted">
                  Open →
                </span>
              </div>
              <h3 className="mt-3 text-base font-semibold text-fg">
                {card.title}
              </h3>
              <p className="mt-1 text-sm leading-6 text-fg-muted">
                {card.description}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* JWT Session Inspector (Educational Demo) */}
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-fg">
              JWT Session Status
            </h2>
            <p className="mt-0.5 text-xs text-fg-muted">
              Verified via <code className="font-mono">GET /api/auth/me</code>{" "}
              using <code className="font-mono">Authorization: Bearer</code> •
              Expires {expiresAtText}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTokenDetails((prev) => !prev)}
            className="rounded-lg border border-line bg-surface-subtle px-3.5 py-2 text-xs font-medium text-fg transition hover:border-line-hover"
          >
            {showTokenDetails ? "Hide JWT Details" : "Inspect JWT"}
          </button>
        </div>

        {showTokenDetails && (
          <div className="mt-4 space-y-3 border-t border-line-subtle pt-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-fg-subtle">
                Access Token (stored in localStorage)
              </p>
              <p className="mt-1 break-all rounded-lg border border-line-subtle bg-input p-3 font-mono text-xs text-fg-secondary">
                {token}
              </p>
            </div>
            {jwtPayload && (
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-fg-subtle">
                  Decoded Payload
                </p>
                <pre className="mt-1 overflow-x-auto rounded-lg border border-line-subtle bg-input p-3 font-mono text-xs text-fg-secondary">
                  {JSON.stringify(jwtPayload, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
