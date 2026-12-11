"use client";

import { useSyncExternalStore } from "react";
import {
  getActiveTheme,
  subscribeTheme,
  type Theme,
  toggleTheme,
} from "@/lib/theme";

type ThemeToggleProps = {
  variant?: "compact" | "full";
};

function getServerSnapshot(): Theme | null {
  return null;
}

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0"
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

export default function ThemeToggle({ variant = "compact" }: ThemeToggleProps) {
  const theme = useSyncExternalStore<Theme | null>(
    subscribeTheme,
    getActiveTheme,
    getServerSnapshot
  );

  const isDark = theme === "dark";
  const label =
    theme === null ? "Theme" : isDark ? "Light Mode" : "Dark Mode";
  const shortLabel = theme === null ? "Theme" : isDark ? "Light" : "Dark";

  if (variant === "full") {
    return (
      <button
        type="button"
        onClick={() => toggleTheme()}
        aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
        aria-pressed={isDark}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-surface-subtle px-4 py-2 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
      >
        {theme === null ? (
          <span className="h-4 w-4 shrink-0" />
        ) : isDark ? (
          <SunIcon />
        ) : (
          <MoonIcon />
        )}
        <span>{label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => toggleTheme()}
      aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
      aria-pressed={isDark}
      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
    >
      {theme === null ? (
        <span className="h-4 w-4 shrink-0" />
      ) : isDark ? (
        <SunIcon />
      ) : (
        <MoonIcon />
      )}
      <span className="hidden sm:inline">{shortLabel}</span>
    </button>
  );
}
