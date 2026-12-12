# Word Buffer Games — Ideas & Planning

This document collects game ideas to help users memorize a large **Word Buffer** (see `docs/word-buffer.md`) without the boring feeling of traditional flashcards or long vocabulary lists.

Each saved word in the database already gives us useful game material:
- `word` (1–60 chars, can also be an idiom or multi-word phrase)
- `meaning` (2–300 chars)
- `example` (3–400 chars)
- `category` (e.g., `Daily Life`, `Travel`, `Idioms & Phrases`, custom categories)

---

## 1. Game Ideas

### 1. Mini Crossword / Word Connect (*Words of Wonders* Twist)
- **Inspiration:** *Words of Wonders* / *Word Ora* (noted in `.Context.md`).
- **How it works:** Auto-generate a small 5–6 word intersecting crossword grid from the user's saved words. Show each word's `meaning` or a blanked-out `example` sentence as the clue. The user taps/drags letters to fill the grid.
- **Why it works:** Relaxing, tactile, feels like a real puzzle game rather than studying.
- **Main catch:** Classic *Words of Wonders* requires all words to come from the exact same 6–7 letters, which is hard to guarantee from random user-saved words. Using clue-based intersecting crosswords fixes that and also trains **meaning**, not just spelling.

### 2. Match Sprint (*Match Madness* Style)
- **How it works:** Two columns on screen (e.g., 5 `word` tiles on the left, 5 `meaning` tiles on the right). Tap matching pairs as fast as possible. Each matched pair disappears and is immediately replaced by a new word from the buffer.
- **Why it kills boredom:** Fast rhythm, combo streaks, and users can review 30–40 words in 90 seconds without noticing.
- **Build complexity:** Low — great candidate for a first playable game.

### 3. Falling Words / Word Defense (Arcade)
- **How it works:** Meanings (or example sentences with a missing word) fall slowly from the top of the screen. The user types or picks the matching saved word before it reaches the bottom.
- **Why it kills boredom:** Gentle time pressure creates focus and flow — hard to get sleepy.
- **Build complexity:** Medium (animation loop, speed scaling, lives/score).

### 4. AI Story Blanks (Context Adventure)
- **How it works:** Pick 6–8 words from the user's buffer and use AI to generate a short, funny 4–5 sentence story with blanks. The user drags or selects the right buffer words into the blanks to unlock the next scene.
- **Why it works:** Brains remember words much better inside a story/context than in isolation.
- **Build complexity:** Medium (depends on AI API latency, prompt reliability, and cost/rate limits).

### 5. "My Buffer" Wordle
- **How it works:** Classic letter-guessing puzzle where the secret word comes from the user's saved buffer. Players can reveal a `meaning` clue, a blanked `example` sentence, or pronunciation audio if stuck.
- **Why it works:** Proven addictive daily loop with a clean UI.
- **Main catch:** Saved words have different lengths (and some are multi-word idioms), so filtering to single words of 4–10 letters is needed.

---

## 2. Design Principles for a Big Buffer

1. **Hide the big number during gameplay:** Never show "150 words left." Pull tiny batches (6–10 words per 2-minute round) so every session feels light and winnable.
2. **Track mastery invisibly:** Add a simple progress state per word (e.g., `new -> learning -> mastered`, plus `times_correct`, `times_wrong`, `last_played_at`) so missed words show up more often and mastered words "graduate."
3. **Staged unlocks (note on buffer limit):**
   - Current Word Buffer max capacity in `docs/word-buffer.md` is **`100` words**, while `.Context.md` mentions unlocking the game at **`150` words**. These two limits will need to be aligned.
   - Consider unlocking a lighter game (like **Match Sprint**) early (e.g., 15–20 words) and unlocking a bigger game (like **Mini Crossword**) at a higher milestone so new users experience the fun right away.

---

## 3. Problems & Challenges I Would Face

> Add the technical, UX, or gameplay problems you expect to run into below so we can design solutions for them one by one.

### Starter Problems to Consider
- [ ] **Buffer limit mismatch:** Word Buffer currently caps at `100` words, while the game unlock idea mentions `150` words.
- [ ] **Phrases & spaces (`Idioms & Phrases`):** Multi-word entries (e.g., *"break a leg"*) behave differently in letter-based games like Crossword or Wordle.
- [ ] **Long meanings on small screens:** `meaning` can be up to `300` characters, which may overflow buttons/cards in fast games like Match Sprint or Falling Words.
- [ ] **Crossword generation algorithm:** Finding 5–6 words from a user's buffer that actually share letters and fit into a clean grid without overlaps/conflicts.
- [ ] **Database changes for progress:** Need fields or a table to track word mastery, game scores, and spaced repetition.

### My Notes & Additional Problems
- [ ] *(Add your own problems here...)*
