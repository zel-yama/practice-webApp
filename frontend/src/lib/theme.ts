export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme";

const listeners = new Set<() => void>();
let isGlobalListenersBound = false;

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.classList.toggle("dark", theme === "dark");
}

export function getActiveTheme(): Theme {
  if (typeof document === "undefined") {
    return "light";
  }
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function setTheme(theme: Theme): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
  applyTheme(theme);
  notifyListeners();
}

export function toggleTheme(): Theme {
  const next: Theme = getActiveTheme() === "dark" ? "light" : "dark";
  setTheme(next);
  return next;
}

function bindGlobalListeners(): void {
  if (isGlobalListenersBound || typeof window === "undefined") {
    return;
  }
  isGlobalListenersBound = true;

  // Keep open browser tabs in sync when the user switches themes.
  window.addEventListener("storage", (event) => {
    if (event.key !== THEME_STORAGE_KEY) {
      return;
    }
    const next: Theme =
      event.newValue === "dark"
        ? "dark"
        : event.newValue === "light"
          ? "light"
          : window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light";
    applyTheme(next);
    notifyListeners();
  });

  // Follow OS theme changes automatically if the user has not saved a manual choice.
  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  mediaQuery.addEventListener("change", (event) => {
    try {
      if (window.localStorage.getItem(THEME_STORAGE_KEY)) {
        return;
      }
    } catch {
      return;
    }
    applyTheme(event.matches ? "dark" : "light");
    notifyListeners();
  });
}

export function subscribeTheme(listener: () => void): () => void {
  bindGlobalListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
