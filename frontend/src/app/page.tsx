import Link from "next/link";
import PracticePreview from "@/components/PracticePreview";

const NAV_LINKS = [
  { href: "#idea", label: "The Idea" },
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How It Works" },
];

const TRADITIONAL_PAIN_POINTS = [
  "Endless flashcards and repetitive grammar quizzes",
  "Rigid lesson trees that feel like school homework",
  "Lots of rules memorized, but little real confidence",
];

const PRACTICE_FIRST_BENEFITS = [
  "100% focused on active practice — no boring drills",
  "Relaxed daily habits for speaking, writing, listening, and reading",
  "Helpful AI feedback and real-world content at your own pace",
];

const FEATURES = [
  {
    number: "01",
    tag: "AI Conversation",
    title: "Speaking Practice",
    description:
      "Talk freely with an AI partner whenever you have a few minutes. Build real speaking confidence in a calm space without feeling judged.",
    highlight: "Best for fluency & everyday conversation",
  },
  {
    number: "02",
    tag: "AI Corrections",
    title: "Writing Practice",
    description:
      "Write short daily notes about your thoughts or your day. The AI gently corrects mistakes and suggests more natural phrasing.",
    highlight: "Best for clearer sentences & grammar",
  },
  {
    number: "03",
    tag: "Pronunciation API",
    title: "Listening Practice",
    description:
      "Search any word with a free pronunciation API like YouGlish to hear how real speakers say it in real contexts.",
    highlight: "Best for natural pronunciation & ear training",
  },
  {
    number: "04",
    tag: "Personalized Reading",
    title: "News Tab",
    description:
      "Browse real news articles matched to your personal interests so reading practice feels genuinely interesting instead of forced.",
    highlight: "Best for real-world vocabulary & reading",
  },
];

const STEPS = [
  {
    step: "Step 01",
    title: "Create your account",
    description:
      "Sign up in seconds and pick your current level (A1 to C2) so practice fits where you are today.",
  },
  {
    step: "Step 02",
    title: "Pick a skill to practice",
    description:
      "Choose what feels right today — chat with AI, write a daily note, look up a word's pronunciation, or read news.",
  },
  {
    step: "Step 03",
    title: "Improve comfortably",
    description:
      "Spend a few relaxed minutes each day practicing real skills and watch your confidence grow naturally.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-neutral-100 text-black">
      {/* Top Navigation */}
      <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="text-sm font-semibold uppercase tracking-widest text-black"
          >
            Practice WebApp
          </Link>

          <nav aria-label="Main navigation" className="hidden gap-8 md:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm text-neutral-600 transition hover:text-black"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-black transition hover:border-black"
            >
              Log In
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800"
            >
              Create Account
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <p className="inline-block rounded-full border border-neutral-300 bg-white px-3.5 py-1 text-xs font-medium uppercase tracking-widest text-neutral-700">
                Practice-First Language App
              </p>

              <h1 className="mt-5 text-4xl font-semibold tracking-tight text-black sm:text-5xl">
                Practice a new language comfortably — without the boring drills.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-7 text-neutral-600">
                There are already plenty of apps for memorizing rules.{" "}
                <span className="font-medium text-black">Practice WebApp</span>{" "}
                is different: it focuses purely on{" "}
                <span className="font-medium text-black">real practice</span> so
                you can improve your speaking, writing, listening, and reading
                in a relaxed and enjoyable way.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/register"
                  className="rounded-lg bg-black px-6 py-3 text-sm font-medium text-white transition hover:bg-neutral-800"
                >
                  Start Practicing Free
                </Link>
                <a
                  href="#idea"
                  className="rounded-lg border border-neutral-300 bg-white px-6 py-3 text-sm font-medium text-black transition hover:border-black"
                >
                  Why Practice Only?
                </a>
              </div>

              <div className="mt-8 flex flex-wrap gap-6 border-t border-neutral-200 pt-6 text-xs text-neutral-600">
                <span>4 core practice modes</span>
                <span>•</span>
                <span>CEFR levels A1–C2</span>
                <span>•</span>
                <span>AI & real-world APIs</span>
              </div>
            </div>

            {/* Interactive representation of the 4 practice modes */}
            <PracticePreview />
          </div>
        </section>

        {/* The Idea Section */}
        <section
          id="idea"
          className="border-y border-neutral-200 bg-white py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-widest text-neutral-500">
                The Idea
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-black">
                Learning apps teach rules. Real fluency comes from practice.
              </h2>
              <p className="mt-3 text-sm leading-6 text-neutral-600">
                Many learners study for months yet still feel nervous speaking
                or writing. Our goal is simple: remove the pressure and give you
                one calm place to actually use the language every day.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 sm:p-8">
                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  Traditional Learning Apps
                </p>
                <h3 className="mt-2 text-lg font-semibold text-neutral-800">
                  Feels like repetitive homework
                </h3>
                <ul className="mt-4 space-y-3 text-sm text-neutral-600">
                  {TRADITIONAL_PAIN_POINTS.map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-neutral-400"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-black bg-white p-6 shadow-sm sm:p-8">
                <p className="text-xs font-semibold uppercase tracking-wider text-black">
                  Practice WebApp
                </p>
                <h3 className="mt-2 text-lg font-semibold text-black">
                  Built purely for comfortable practice
                </h3>
                <ul className="mt-4 space-y-3 text-sm text-neutral-700">
                  {PRACTICE_FIRST_BENEFITS.map((benefit) => (
                    <li key={benefit} className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-black"
                      />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-widest text-neutral-500">
              Four Ways to Practice
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-black">
              Every core skill, kept simple in one place.
            </h2>
            <p className="mt-3 text-sm leading-6 text-neutral-600">
              Each tool targets a real language skill using AI assistants and
              free real-world APIs, without clutter or complicated menus.
            </p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <article
                key={feature.number}
                className="flex flex-col justify-between rounded-2xl border border-neutral-300 bg-white p-6 shadow-sm transition hover:border-black"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold tracking-widest text-neutral-400">
                      {feature.number}
                    </span>
                    <span className="rounded-full border border-neutral-200 bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700">
                      {feature.tag}
                    </span>
                  </div>
                  <h3 className="mt-4 text-xl font-semibold text-black">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-neutral-600">
                    {feature.description}
                  </p>
                </div>

                <p className="mt-6 border-t border-neutral-200 pt-4 text-xs font-medium text-neutral-800">
                  {feature.highlight}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* How It Works Section */}
        <section
          id="how-it-works"
          className="border-t border-neutral-200 bg-white py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-widest text-neutral-500">
                How It Works
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-black">
                Simple enough to use every day.
              </h2>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6"
                >
                  <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">
                    {item.step}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-black">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-neutral-600">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom CTA Section */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="rounded-2xl bg-black px-6 py-12 text-center text-white sm:px-12">
            <p className="text-xs font-medium uppercase tracking-widest text-neutral-400">
              Ready to Begin?
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">
              Make language practice the easiest part of your day.
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-neutral-300">
              Create your account, choose your level, and start practicing
              speaking, writing, listening, and reading at your own pace.
            </p>
            <div className="mt-8 flex justify-center">
              <Link
                href="/register"
                className="rounded-lg bg-white px-6 py-3 text-sm font-medium text-black transition hover:bg-neutral-200"
              >
                Create Your Free Account
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-neutral-500 sm:flex-row sm:px-6">
          <p className="font-medium text-neutral-700">
            Practice WebApp — Built for relaxed, real-world language practice.
          </p>
          <div className="flex items-center gap-6">
            <a href="#idea" className="transition hover:text-black">
              The Idea
            </a>
            <a href="#features" className="transition hover:text-black">
              Features
            </a>
            <Link href="/login" className="transition hover:text-black">
              Log In
            </Link>
            <Link href="/register" className="transition hover:text-black">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
