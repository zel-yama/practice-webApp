# Dark Mode & Global Colors — Task Guide & Tech Explanation

This document explains how **Dark Mode** and the **centralized color variables** in `frontend/src/app/globals.css` work so you can change the colors of the entire site (both light and dark themes) from one single file.

---

## 1. Feature Overview

- **One file for all colors:** Every background, surface, text, border, button, danger, warning, and banner color lives as a CSS variable inside `frontend/src/app/globals.css`.
- **Automatic Light & Dark switching:** Components use semantic Tailwind classes like `bg-page`, `bg-surface`, `text-fg`, `border-line`, and `bg-accent` instead of hardcoded colors (`bg-white`, `text-black`, `bg-neutral-*`). When `.dark` is toggled on `<html>`, CSS variables swap automatically across the entire site.
- **One-click theme toggle:** Available in the landing page header, login/register pages, and inside **Profile & Settings** (`/profile`) in the practice area.
- **Persistent preference + OS default:** Saves `"light"` or `"dark"` in `localStorage` under `"theme"`. If never set, it follows the operating system (`prefers-color-scheme: dark`).
- **No flash on reload:** A tiny inline script in `frontend/src/app/layout.tsx` sets `.dark` on `<html>` before React hydrates so the page never flashes white on reload.
- **Multi-tab sync:** Toggling dark mode in one browser tab updates other open tabs automatically.

---

## 2. How to Change Site Colors (Single File)

Open `frontend/src/app/globals.css` and edit the CSS variables inside `:root` (Light Mode) or `.dark` (Dark Mode):

| Group | Example CSS Variables | Tailwind Utility Classes |
|---|---|---|
| **Backgrounds & Surfaces** | `--bg-page`, `--bg-surface`, `--bg-surface-subtle`, `--bg-surface-muted`, `--bg-input` | `bg-page`, `bg-surface`, `bg-surface-subtle`, `bg-surface-muted`, `bg-input` |
| **Text / Foregrounds** | `--text-primary`, `--text-secondary`, `--text-muted`, `--text-subtle`, `--text-faint` | `text-fg`, `text-fg-secondary`, `text-fg-muted`, `text-fg-subtle`, `text-fg-faint` |
| **Borders / Lines** | `--line-subtle`, `--line-default`, `--line-hover`, `--line-strong` | `border-line-subtle`, `border-line`, `hover:border-line-hover`, `focus:border-line-strong` |
| **Primary Accent** | `--accent-bg`, `--accent-bg-hover`, `--accent-text` | `bg-accent`, `hover:bg-accent-hover`, `text-accent-fg` |
| **CTA Banner** | `--banner-bg`, `--banner-text`, `--banner-btn-bg` | `bg-banner`, `text-banner-fg`, `bg-banner-btn` |
| **Danger / Errors** | `--danger-bg`, `--danger-bg-subtle`, `--danger-line`, `--danger-text` | `bg-danger`, `bg-danger-subtle`, `border-danger-line`, `text-danger-fg` |
| **Warning** | `--warning-bg-subtle`, `--warning-badge-bg`, `--warning-line`, `--warning-text` | `bg-warning-subtle`, `bg-warning-badge`, `border-warning-line`, `text-warning-fg` |

---

## 3. How Tailwind CSS v4 `@theme inline` Connects Variables

In `frontend/src/app/globals.css`:

```css
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

:root {
  --bg-page: #f5f5f5;
  --text-primary: #0a0a0a;
}

.dark {
  --bg-page: #0a0a0a;
  --text-primary: #fafafa;
}

@theme inline {
  --color-page: var(--bg-page);
  --color-fg: var(--text-primary);
}
```

### Key Concepts
- **`@theme inline`:** Maps each CSS variable (`--bg-page`, `--text-primary`, etc.) to a Tailwind v4 color token (`--color-page`, `--color-fg`). Because it references the CSS variable directly, changing `.dark` on `<html>` updates every element using `bg-page` or `text-fg` without needing duplicate `dark:` classes on every tag.
- **`color-scheme: light` / `color-scheme: dark`:** Tells the browser to style native scrollbars, `<select>` dropdowns, and search inputs to match the active theme.

---

## 4. Architecture & Files

| File | Role |
|---|---|
| `frontend/src/app/globals.css` | Single source of truth for all light and dark CSS color variables and Tailwind `@theme inline` tokens. |
| `frontend/src/app/layout.tsx` | Runs a small inline `<script>` in `<head>` to apply `.dark` before first paint, preventing a flash of light mode. |
| `frontend/src/lib/theme.ts` | Manages reading, setting, toggling, and subscribing to theme changes across tabs and OS updates. |
| `frontend/src/components/ThemeToggle.tsx` | Reusable toggle button (`compact` and `full` variants) using React's `useSyncExternalStore` so server and client HTML stay in sync with zero hydration warnings. |
| All pages & `PracticeShell.tsx` | Use semantic color classes backed by `globals.css` variables. |
