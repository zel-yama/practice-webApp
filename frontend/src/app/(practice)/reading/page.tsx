"use client";

import { useState } from "react";
import { usePracticeUser } from "@/components/PracticeShell";

export default function ReadingPage() {
  const { user } = usePracticeUser();
  const [selectedInterest, setSelectedInterest] = useState<string>("all");

  return (
    <section className="rounded-2xl border border-neutral-300 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-neutral-500">
            Skill 01 • Reading
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-black">
            Reading Practice
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Read real-world articles matched to the interests you picked at
            sign-up.
          </p>
        </div>
        <span className="rounded-full border border-neutral-300 bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700">
          News API
        </span>
      </div>

      <div className="mt-6 space-y-4 border-t border-neutral-200 pt-6">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedInterest("all")}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              selectedInterest === "all"
                ? "bg-black text-white"
                : "border border-neutral-300 bg-neutral-50 text-neutral-700 hover:border-black"
            }`}
          >
            All Topics
          </button>
          {user.interests.map((interest) => (
            <button
              key={interest}
              type="button"
              onClick={() => setSelectedInterest(interest)}
              className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition ${
                selectedInterest === interest
                  ? "bg-black text-white"
                  : "border border-neutral-300 bg-neutral-50 text-neutral-700 hover:border-black"
              }`}
            >
              {interest}
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            {selectedInterest === "all"
              ? "Recommended Feed"
              : `Topic: ${selectedInterest}`}
          </p>
          <p className="mt-2 text-sm font-medium text-black">
            Live news articles for your selected interests will appear here.
          </p>
          <p className="mt-1 text-xs text-neutral-600">
            Next step: connect a free News API endpoint on the FastAPI backend
            to load real articles tailored to CEFR {user.english_level}.
          </p>
        </div>
      </div>
    </section>
  );
}
