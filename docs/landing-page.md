# Landing Page — Task Guide & Tech Explanation

This document explains everything built for the **Landing Page** task, how the page presents the app's core idea, and how each frontend technology works.

---

## 1. What Was Built

A clean, **monochrome (black-and-white)** landing page at `http://localhost:3000/` that matches the visual design of the registration page (`/register`) and clearly explains what **Practice WebApp** is about.

### Page Structure

```text
┌──────────────────────────────────────────────────────────────────┐
│ Header: Practice WebApp | The Idea | Features | How It Works | CTA│
├──────────────────────────────────────────────────────────────────┤
│ Hero Section                                                     │
│  Left: Headline + Practice-First Idea + CTAs (/register, #idea)  │
│  Right: Interactive Practice Preview (Speaking/Writing/          │
│         Listening/News tabs showing real examples)               │
├──────────────────────────────────────────────────────────────────┤
│ The Idea (#idea)                                                 │
│  Comparison: Traditional Learning Apps vs. Practice WebApp       │
├──────────────────────────────────────────────────────────────────┤
│ Four Ways to Practice (#features)                                │
│  01 Speaking Practice (AI Conversation)                          │
│  02 Writing Practice (Daily Notes + AI Corrections)              │
│  03 Listening Practice (Pronunciation API / YouGlish)            │
│  04 News Tab (Interest-Based Reading)                            │
├──────────────────────────────────────────────────────────────────┤
│ How It Works (#how-it-works)                                     │
│  Step 01: Create Account -> Step 02: Pick a Skill -> Step 03     │
├──────────────────────────────────────────────────────────────────┤
│ Bottom CTA Banner (Black card -> /register) + Footer             │
└──────────────────────────────────────────────────────────────────┘
```

---

## 2. Frontend Explained (Next.js + React + TypeScript + Tailwind CSS)

### A. Server Component vs. Client Component Split
**Tech: Next.js App Router**

In Next.js App Router, every component is a **Server Component** by default — it renders HTML without shipping unnecessary JavaScript to the browser.

- **`frontend/src/app/page.tsx` (Server Component):** Contains all static sections (Navigation, Hero copy, The Idea comparison, Features grid, How It Works steps, CTA, and Footer). It has **no** `"use client"` directive, keeping the page fast and lightweight.
- **`frontend/src/components/PracticePreview.tsx` (Client Component):** Uses `"use client"` at the top because visitors can click between the 4 tabs (`Speaking`, `Writing`, `Listening`, `News`) to preview each practice mode. Keeping only this small interactive widget as a Client Component is a core Next.js best practice.

### B. Avoiding Duplicated Code with `.map()`
**Tech: React + TypeScript Arrays**

Instead of copying and pasting the same HTML card 4 times for the features or 3 times for the steps, we store the content in plain arrays (`FEATURES`, `STEPS`, `NAV_LINKS`, `PRACTICE_MODES`) and render them with `.map()`:

```tsx
{FEATURES.map((feature) => (
  <article key={feature.number}>
    <h3>{feature.title}</h3>
    <p>{feature.description}</p>
  </article>
))}
```

- **Why this helps:** Less repetition, easier to read, and updating a card style updates all cards at once.
- **`key` prop:** React uses `key` (such as `feature.number` or `mode.id`) to track each item in a list efficiently.

### C. Simple Interactive State (`useState`)
**Tech: React Hooks + TypeScript Union Types**

Inside `PracticePreview.tsx`, a single `useState` hook tracks which tab is currently selected:

```tsx
type PracticeModeId = "speaking" | "writing" | "listening" | "news";
const [activeId, setActiveId] = useState<PracticeModeId>("speaking");
```

- The TypeScript union type (`"speaking" | "writing" | "listening" | "news"`) prevents typos by ensuring `activeId` can only be one of the four valid tabs.
- When a user clicks a tab button, `setActiveId(mode.id)` updates the state and React automatically re-renders the preview panel.

### D. Responsive Layout & Monochrome Styling
**Tech: Tailwind CSS v4**

- **Responsive grids:** Classes like `grid gap-6 sm:grid-cols-2` and `lg:grid-cols-2` display 1 column on phones and 2 columns on tablets/desktops automatically.
- **Sticky header:** `sticky top-0 z-10 bg-white/90 backdrop-blur` keeps the navigation bar accessible as the user scrolls down the page.
- **Smooth scrolling:** Adding `scroll-smooth` to `<html>` in `frontend/src/app/layout.tsx` makes anchor links (`#idea`, `#features`, `#how-it-works`) scroll smoothly instead of jumping abruptly.
- **Next.js `<Link>` vs `<a>`:** We use `<Link href="/register">` for navigating between Next.js routes (instant client-side navigation) and standard `<a href="#features">` for jumping to sections on the same page.

---

## 3. Files Added & Updated

| File | Purpose |
| --- | --- |
| `frontend/src/components/PracticePreview.tsx` | Interactive 4-tab preview widget showing Speaking, Writing, Listening, and News examples |
| `frontend/src/app/page.tsx` | Full landing page explaining the app idea, features, and workflow |
| `frontend/src/app/layout.tsx` | Added `scroll-smooth` and updated page title/description metadata |
| `docs/landing-page.md` | This documentation explaining what was built and why |

---

## 4. How to Run & Verify Locally

1. **Start the frontend dev server:**
   ```bash
   cd frontend
   pnpm dev
   ```
2. **View the landing page:**
   - Open [http://localhost:3000](http://localhost:3000) in your browser.
   - Click through the **Speaking**, **Writing**, **Listening**, and **News** tabs in the hero preview card.
   - Click the top navigation links (`The Idea`, `Features`, `How It Works`) to verify smooth scrolling.
   - Click **Create Account** or **Start Practicing Free** to navigate to `/register`.
3. **Run lint and production build checks:**
   ```bash
   cd frontend
   pnpm lint
   pnpm build
   ```
