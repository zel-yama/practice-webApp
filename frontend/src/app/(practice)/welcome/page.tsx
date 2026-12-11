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
      <section className="rounded-2xl border border-neutral-300 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="inline-block rounded-full border border-neutral-300 bg-neutral-100 px-3 py-1 text-xs font-medium uppercase tracking-widest text-neutral-700">
            Overview • JWT Authenticated
          </p>
          <span className="rounded-full bg-black px-3 py-1 text-xs font-medium text-white">
            Level {user.english_level}
          </span>
        </div>

        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-black sm:text-4xl">
          Welcome, {user.first_name} {user.last_name}!
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-600">
          Pick any skill from the sidebar on the left—or choose a card below—to
          start practicing at your own pace.
        </p>

        {/* Profile Summary */}
        <div className="mt-6 grid gap-4 border-t border-neutral-200 pt-6 sm:grid-cols-3">
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Email
            </p>
            <p className="mt-1 truncate text-sm font-medium text-black">
              {user.email}
            </p>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              English Level
            </p>
            <p className="mt-1 text-sm font-medium text-black">
              CEFR {user.english_level}
            </p>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              News Interests
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {user.interests.length > 0 ? (
                user.interests.map((topic) => (
                  <span
                    key={topic}
                    className="rounded-full border border-neutral-300 bg-white px-2.5 py-0.5 text-xs font-medium capitalize text-black"
                  >
                    {topic}
                  </span>
                ))
              ) : (
                <span className="text-sm text-neutral-500">None selected</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Quick Skill Links */}
      <section>
        <h2 className="mb-4 text-lg font-semibold text-black">
          Choose a Skill
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {SKILL_CARDS.map((card) => (
            <Link
              key={card.href}
              href={card.href}
              className="rounded-2xl border border-neutral-300 bg-white p-5 shadow-sm transition hover:border-black"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold tracking-widest text-neutral-400">
                  {card.number}
                </span>
                <span className="text-xs font-medium text-neutral-600">
                  Open →
                </span>
              </div>
              <h3 className="mt-3 text-base font-semibold text-black">
                {card.title}
              </h3>
              <p className="mt-1 text-sm leading-6 text-neutral-600">
                {card.description}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* JWT Session Inspector (Educational Demo) */}
      <section className="rounded-2xl border border-neutral-300 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-black">
              JWT Session Status
            </h2>
            <p className="mt-0.5 text-xs text-neutral-600">
              Verified via <code className="font-mono">GET /api/auth/me</code>{" "}
              using <code className="font-mono">Authorization: Bearer</code> •
              Expires {expiresAtText}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTokenDetails((prev) => !prev)}
            className="rounded-lg border border-neutral-300 bg-neutral-50 px-3.5 py-2 text-xs font-medium text-black transition hover:border-black"
          >
            {showTokenDetails ? "Hide JWT Details" : "Inspect JWT"}
          </button>
        </div>

        {showTokenDetails && (
          <div className="mt-4 space-y-3 border-t border-neutral-200 pt-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Access Token (stored in localStorage)
              </p>
              <p className="mt-1 break-all rounded-lg border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs text-neutral-800">
                {token}
              </p>
            </div>
            {jwtPayload && (
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                  Decoded Payload
                </p>
                <pre className="mt-1 overflow-x-auto rounded-lg border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs text-neutral-800">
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
