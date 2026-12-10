"use client";

import Link from "next/link";
import { useState } from "react";
import { usePracticeUser } from "@/components/PracticeShell";
import { formatCountdown } from "@/lib/auth";

const SKILL_CARDS = [
  {
    href: "/reading",
    number: "01",
    title: "Reading",
    description:
      "Read real-world articles matched to the interests you picked at sign-up.",
  },
  {
    href: "/speaking",
    number: "02",
    title: "Speaking",
    description:
      "Have a relaxed conversation with an AI partner tailored to your English level.",
  },
  {
    href: "/writing",
    number: "03",
    title: "Writing",
    description:
      "Write a short daily note and get AI help to fix sentence syntax and grammar.",
  },
  {
    href: "/listening",
    number: "04",
    title: "Listening",
    description:
      "Look up any word to hear real native pronunciation in context.",
  },
];

export default function WelcomePage() {
  const {
    user,
    token,
    jwtPayload,
    secondsUntilExpiry,
    refreshLeadSeconds,
    hasRefreshToken,
    isRefreshing,
    refreshCount,
    lastRefreshedAt,
    refreshError,
    refreshSession,
  } = usePracticeUser();
  const [showTokenDetails, setShowTokenDetails] = useState(false);

  const expiresAtText = jwtPayload?.exp
    ? new Date(jwtPayload.exp * 1000).toLocaleString()
    : "Unknown";
  const lastRefreshedText = lastRefreshedAt
    ? new Date(lastRefreshedAt).toLocaleTimeString()
    : "Not yet refreshed";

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
              JWT Session Status &amp; Auto-Refresh Timer
            </h2>
            <p className="mt-0.5 text-xs text-neutral-600">
              Verified via <code className="font-mono">GET /api/auth/me</code>{" "}
              and kept alive via{" "}
              <code className="font-mono">POST /api/auth/refresh</code> •
              Expires {expiresAtText}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshSession()}
              disabled={isRefreshing || !hasRefreshToken}
              className="rounded-lg border border-black bg-black px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:border-neutral-300 disabled:bg-neutral-200 disabled:text-neutral-500"
            >
              {isRefreshing ? "Refreshing..." : "Refresh Token Now"}
            </button>
            <button
              type="button"
              onClick={() => setShowTokenDetails((prev) => !prev)}
              className="rounded-lg border border-neutral-300 bg-neutral-50 px-3.5 py-2 text-xs font-medium text-black transition hover:border-black"
            >
              {showTokenDetails ? "Hide JWT Details" : "Inspect JWT"}
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">
              Time Until Expiry
            </p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-black">
              {secondsUntilExpiry !== null
                ? formatCountdown(secondsUntilExpiry)
                : "--:--"}
            </p>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">
              Auto-Refresh Trigger
            </p>
            <p className="mt-1 text-sm font-medium text-black">
              {hasRefreshToken
                ? `At ${formatCountdown(refreshLeadSeconds)} remaining`
                : "Log in again to enable"}
            </p>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">
              Refreshes This Session
            </p>
            <p className="mt-1 text-sm font-medium text-black">
              {refreshCount} ({lastRefreshedText})
            </p>
          </div>
        </div>

        {refreshError && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-black bg-neutral-100 px-3 py-2 text-xs text-black"
          >
            Refresh error: {refreshError}
          </p>
        )}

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
