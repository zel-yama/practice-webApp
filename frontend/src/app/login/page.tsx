"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { apiFetch } from "@/lib/api";
import { type LoginResponse, setAuthTokens } from "@/lib/auth";

type LoginForm = {
  email: string;
  password: string;
};

const INITIAL_FORM: LoginForm = {
  email: "",
  password: "",
};

const INPUT_CLASS =
  "w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-400 focus:border-black focus:outline-none";

export default function LoginPage() {
  const router = useRouter();
  const [form, setForm] = useState<LoginForm>(INITIAL_FORM);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const data = await apiFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setAuthTokens(data.access_token, data.refresh_token);
      router.push("/welcome");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not log in right now."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-neutral-100 px-4 py-12 font-sans text-black">
      <div className="w-full max-w-md rounded-2xl border border-neutral-300 bg-white p-8 shadow-sm">
        <div className="mb-8">
          <Link
            href="/"
            className="text-xs font-medium uppercase tracking-widest text-neutral-500 hover:text-black"
          >
            Practice WebApp
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-black">
            Log in to your account
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Sign in with your email and password to open your welcome page.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-black bg-neutral-100 px-3.5 py-2.5 text-sm text-black"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-neutral-700"
            >
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={handleChange}
              placeholder="you@example.com"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-neutral-700"
            >
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={form.password}
              onChange={handleChange}
              placeholder="Enter your password"
              className={INPUT_CLASS}
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-2 w-full rounded-lg bg-black px-4 py-3 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-400"
          >
            {isSubmitting ? "Logging in..." : "Log In"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-neutral-600">
          Don&apos;t have an account yet?{" "}
          <Link
            href="/register"
            className="font-medium text-black underline underline-offset-4 hover:text-neutral-700"
          >
            Create one
          </Link>
        </p>
      </div>
    </main>
  );
}
