"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { apiFetch } from "@/lib/api";
import { type LoginResponse, setAuthTokens } from "@/lib/auth";

const ENGLISH_LEVELS = [
  { value: "A1", label: "A1 — Beginner" },
  { value: "A2", label: "A2 — Elementary" },
  { value: "B1", label: "B1 — Intermediate" },
  { value: "B2", label: "B2 — Upper Intermediate" },
  { value: "C1", label: "C1 — Advanced" },
  { value: "C2", label: "C2 — Proficient" },
] as const;

const INTEREST_OPTIONS = [
  { value: "technology", label: "Technology" },
  { value: "business", label: "Business" },
  { value: "science", label: "Science" },
  { value: "sports", label: "Sports" },
  { value: "health", label: "Health" },
  { value: "entertainment", label: "Entertainment" },
  { value: "world", label: "World" },
  { value: "travel", label: "Travel" },
] as const;

type RegisterForm = {
  first_name: string;
  last_name: string;
  english_level: string;
  interests: string[];
  email: string;
  password: string;
  confirm_password: string;
};

type RegisteredUser = {
  id: number;
  first_name: string;
  last_name: string;
  english_level: string;
  interests: string[];
  email: string;
};

const INITIAL_FORM: RegisterForm = {
  first_name: "",
  last_name: "",
  english_level: "B1",
  interests: [],
  email: "",
  password: "",
  confirm_password: "",
};

const INPUT_CLASS =
  "w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-400 focus:border-black focus:outline-none";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState<RegisterForm>(INITIAL_FORM);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdUser, setCreatedUser] = useState<RegisteredUser | null>(null);

  function handleChange(
    event: ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function toggleInterest(topic: string) {
    setForm((prev) => {
      const exists = prev.interests.includes(topic);
      const interests = exists
        ? prev.interests.filter((item) => item !== topic)
        : [...prev.interests, topic];
      return { ...prev, interests };
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (form.interests.length === 0) {
      setError("Please select at least one interest for your News tab.");
      return;
    }

    if (form.password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (form.password !== form.confirm_password) {
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);

    try {
      const user = await apiFetch<RegisteredUser>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(form),
      });

      // Automatically log in the newly registered user and open their personalized Reading feed.
      try {
        const loginData = await apiFetch<LoginResponse>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({
            email: form.email,
            password: form.password,
          }),
        });
        setAuthTokens(loginData.access_token, loginData.refresh_token);
        router.push("/reading");
        return;
      } catch {
        // Fallback: if auto-login fails, still show the registration success screen.
      }

      setCreatedUser(user);
      setForm(INITIAL_FORM);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not complete registration."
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
            Create your account
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Tell us a little about yourself to start practicing English.
          </p>
        </div>

        {createdUser ? (
          <div className="space-y-5 rounded-xl border border-black bg-neutral-50 p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                Registration complete
              </p>
              <h2 className="mt-1 text-lg font-semibold text-black">
                Welcome, {createdUser.first_name} {createdUser.last_name}!
              </h2>
              <p className="mt-1 text-sm text-neutral-600">
                Account created for <span className="font-medium text-black">{createdUser.email}</span>{" "}
                at English level <span className="font-medium text-black">{createdUser.english_level}</span>.
              </p>
              {createdUser.interests.length > 0 && (
                <p className="mt-2 text-xs text-neutral-600">
                  News interests:{" "}
                  <span className="font-medium capitalize text-black">
                    {createdUser.interests.join(", ")}
                  </span>
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <Link
                href="/login"
                className="w-full rounded-lg bg-black px-4 py-2.5 text-center text-sm font-medium text-white transition hover:bg-neutral-800"
              >
                Go to Login
              </Link>
              <button
                type="button"
                onClick={() => setCreatedUser(null)}
                className="w-full rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium text-black transition hover:border-black"
              >
                Register another account
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-black bg-neutral-100 px-3.5 py-2.5 text-sm text-black"
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="first_name"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-neutral-700"
                >
                  First Name
                </label>
                <input
                  id="first_name"
                  name="first_name"
                  type="text"
                  required
                  value={form.first_name}
                  onChange={handleChange}
                  placeholder="Alex"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="last_name"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-neutral-700"
                >
                  Last Name
                </label>
                <input
                  id="last_name"
                  name="last_name"
                  type="text"
                  required
                  value={form.last_name}
                  onChange={handleChange}
                  placeholder="Martin"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="english_level"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-neutral-700"
              >
                English Level
              </label>
              <select
                id="english_level"
                name="english_level"
                value={form.english_level}
                onChange={handleChange}
                className={INPUT_CLASS}
              >
                {ENGLISH_LEVELS.map((level) => (
                  <option key={level.value} value={level.value}>
                    {level.label}
                  </option>
                ))}
              </select>
            </div>

            <fieldset>
              <legend className="mb-1 block text-xs font-medium uppercase tracking-wide text-neutral-700">
                Interests (for your News tab)
              </legend>
              <p className="mb-2.5 text-xs text-neutral-500">
                Choose at least one topic so we can recommend news you enjoy reading.
              </p>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((topic) => {
                  const isSelected = form.interests.includes(topic.value);
                  return (
                    <button
                      key={topic.value}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => toggleInterest(topic.value)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                        isSelected
                          ? "border-black bg-black text-white"
                          : "border-neutral-300 bg-white text-neutral-700 hover:border-black hover:text-black"
                      }`}
                    >
                      {topic.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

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
                minLength={8}
                value={form.password}
                onChange={handleChange}
                placeholder="At least 8 characters"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="confirm_password"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-neutral-700"
              >
                Confirm Password
              </label>
              <input
                id="confirm_password"
                name="confirm_password"
                type="password"
                required
                minLength={8}
                value={form.confirm_password}
                onChange={handleChange}
                placeholder="Re-enter your password"
                className={INPUT_CLASS}
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 w-full rounded-lg bg-black px-4 py-3 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-400"
            >
              {isSubmitting ? "Creating account..." : "Create Account"}
            </button>

            <p className="pt-2 text-center text-sm text-neutral-600">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-medium text-black underline underline-offset-4 hover:text-neutral-700"
              >
                Log in
              </Link>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
