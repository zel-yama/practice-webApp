"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import {
  type AuthUser,
  clearToken,
  decodeJwtPayload,
  getToken,
  type JwtPayload,
} from "@/lib/auth";

const DEMO_MODES = [
  {
    number: "01",
    title: "Speaking Practice",
    description:
      "Have a relaxed conversation with an AI partner tailored to your English level.",
  },
  {
    number: "02",
    title: "Writing Practice",
    description:
      "Write a short daily note and receive gentle AI grammar and phrasing fixes.",
  },
  {
    number: "03",
    title: "Listening Practice",
    description:
      "Look up any word to hear real native pronunciation in context.",
  },
  {
    number: "04",
    title: "News Tab",
    description:
      "Read real-world articles matched to the interests you picked at sign-up.",
  },
];

export default function WelcomePage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setActiveToken] = useState<string | null>(null);
  const [jwtPayload, setJwtPayload] = useState<JwtPayload | null>(null);
  const [showTokenDetails, setShowTokenDetails] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadSession() {
      const savedToken = getToken();
      if (!savedToken) {
        router.replace("/login");
        return;
      }

      try {
        const currentUser = await apiFetch<AuthUser>("/api/auth/me", {
          headers: {
            Authorization: `Bearer ${savedToken}`,
          },
        });

        if (cancelled) {
          return;
        }

        setUser(currentUser);
        setActiveToken(savedToken);
        setJwtPayload(decodeJwtPayload(savedToken));
        setIsLoading(false);
      } catch {
        clearToken();
        if (!cancelled) {
          router.replace("/login");
        }
      }
    }

    loadSession();

    return () => {
      cancelled = true;
    };
  }, [router]);

  function handleLogout() {
    clearToken();
    router.push("/login");
  }

  if (isLoading || !user) {
    return (
      <main className="flex flex-1 items-center justify-center bg-neutral-100 px-4 py-12 text-black">
        <div className="rounded-2xl border border-neutral-300 bg-white px-8 py-6 text-center shadow-sm">
          <p className="text-sm font-medium text-black">
            Verifying your JWT session...
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Checking your token with the backend.
          </p>
        </div>
      </main>
    );
  }

  const expiresAtText = jwtPayload?.exp
    ? new Date(jwtPayload.exp * 1000).toLocaleString()
    : "Unknown";

  return (
    <div className="flex min-h-screen flex-col bg-neutral-100 text-black">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="text-sm font-semibold uppercase tracking-widest text-black"
          >
            Practice WebApp
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-full border border-neutral-300 bg-neutral-50 px-3 py-1 text-xs font-medium text-neutral-700 sm:inline-block">
              {user.first_name} {user.last_name} • {user.english_level}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-black bg-white px-4 py-2 text-xs font-medium text-black transition hover:bg-black hover:text-white"
            >
              Log Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-10 sm:px-6">
        {/* Welcome Hero Card */}
        <section className="rounded-2xl border border-neutral-300 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="inline-block rounded-full border border-neutral-300 bg-neutral-100 px-3 py-1 text-xs font-medium uppercase tracking-widest text-neutral-700">
              Demo Welcome Page • JWT Authenticated
            </p>
            <span className="rounded-full bg-black px-3 py-1 text-xs font-medium text-white">
              Level {user.english_level}
            </span>
          </div>

          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-black sm:text-4xl">
            Welcome, {user.first_name} {user.last_name}!
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-600">
            You are successfully logged in with a verified JSON Web Token (JWT).
            This is a demo welcome page confirming that your account and
            protected session work end-to-end.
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

          {showTokenDetails && token && (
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

        {/* Demo Practice Modes Grid */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-black">
              Practice Modes (Demo Preview)
            </h2>
            <span className="text-xs text-neutral-500">
              Coming in next steps
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {DEMO_MODES.map((mode) => (
              <article
                key={mode.number}
                className="rounded-2xl border border-neutral-300 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-widest text-neutral-400">
                    {mode.number}
                  </span>
                  <span className="rounded-full border border-neutral-200 bg-neutral-100 px-2.5 py-0.5 text-xs font-medium text-neutral-600">
                    Demo — Coming Soon
                  </span>
                </div>
                <h3 className="mt-3 text-base font-semibold text-black">
                  {mode.title}
                </h3>
                <p className="mt-1 text-sm leading-6 text-neutral-600">
                  {mode.description}
                </p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
