import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center bg-neutral-100 px-4 py-16 font-sans text-black">
      <div className="w-full max-w-lg rounded-2xl border border-neutral-300 bg-white p-10 text-center shadow-sm">
        <p className="text-xs font-medium uppercase tracking-widest text-neutral-500">
          Practice WebApp
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-black">
          Practice English comfortably
        </h1>
        <p className="mt-3 text-sm leading-6 text-neutral-600">
          Build confidence in English at your own pace with simple, focused
          AI-powered practice tools.
        </p>
        <div className="mt-8 flex justify-center">
          <Link
            href="/register"
            className="rounded-lg bg-black px-6 py-3 text-sm font-medium text-white transition hover:bg-neutral-800"
          >
            Create Account
          </Link>
        </div>
      </div>
    </main>
  );
}
