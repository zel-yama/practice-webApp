# Word Buffer — Task Guide & Tech Explanation

This document explains how the **Word Buffer** feature is built across PostgreSQL, FastAPI, and Next.js so users can save new English words with meanings and example sentences, organize them into fixed and custom categories, and drill down through `Categories -> List Words -> Word Card`.

---

## 1. Feature Overview & Limits

- **Fixed Categories (5 starter categories per user):**
  1. `Daily Life`
  2. `Work & Business`
  3. `Travel`
  4. `Academic & Tech`
  5. `Idioms & Phrases`
  - Automatically created for each user on first visit.
  - Cannot be renamed or deleted so every user always has a safe fallback category.
- **Custom Categories (up to 5 per user):**
  - Users can **create**, **rename (modify)**, and **delete** their own custom categories.
  - Deleting a custom category safely moves any words inside it to `Daily Life` so no vocabulary is lost.
- **Word Buffer Limits & Validation (Frontend + Backend):**
  - **Max buffer capacity:** `100` saved words per user (with a live progress bar in the UI).
  - **Word length:** `1–60` characters, must include at least one letter, no duplicates per user (case-insensitive).
  - **Meaning length:** `2–300` characters.
  - **Example sentence length:** `3–400` characters.
  - **Category name length:** `2–40` characters, must include at least one letter, unique per user (case-insensitive).

---

## 2. Database Schema (SQLAlchemy + Alembic)

Migration: `backend/alembic/versions/0003_create_word_buffer_tables.py`

```text
users (1) ────────< (N) word_categories (1) ────────< (N) saved_words
                          - id (PK)                         - id (PK)
                          - user_id (FK -> users.id)        - user_id (FK -> users.id)
                          - name (String 40)                - category_id (FK -> word_categories.id)
                          - is_fixed (Boolean)              - word (String 60)
                          - created_at                      - meaning (String 300)
                                                            - example (String 400)
                                                            - created_at / updated_at
```

### Key Technologies Learned Here
- **Foreign Keys (`ForeignKey`):** Links each category and word to its owner (`users.id`) and links each word to its category (`word_categories.id`).
- **One-to-Many Relationships (`relationship` + `selectinload`):** Lets SQLAlchemy load a word together with its category cleanly in two fast queries instead of an N+1 query loop.
- **Unique Constraint (`UniqueConstraint("user_id", "name")`):** Prevents the same user from having two categories with the exact same name, while still allowing two different users to use the same category name.
- **SQL Aggregation (`func.count` + `GROUP BY`):** Counts how many words belong to each category directly in PostgreSQL.

---

## 3. REST API Endpoints (`backend/app/api/routes/words.py`)

All endpoints require a valid JWT access token (`Authorization: Bearer <token>`).

### Categories
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/words/categories` | List the user's 5 fixed + custom categories with word counts and limits |
| `POST` | `/api/words/categories` | Create a new custom category (max 5 custom) |
| `PUT` | `/api/words/categories/{id}` | Rename a custom category |
| `DELETE` | `/api/words/categories/{id}` | Delete a custom category and move its words to `Daily Life` |

### Words
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/words?category_id=&search=&page=1&page_size=9` | List paginated words, optionally filtered by category and search text |
| `POST` | `/api/words` | Save a new word (checks max buffer size, category ownership, duplicates) |
| `PUT` | `/api/words/{id}` | Update a word's text, meaning, example, or category |
| `DELETE` | `/api/words/{id}` | Permanently delete a saved word |

---

## 4. Frontend Architecture (`frontend/src/app/(practice)/words/page.tsx`)

- **Shared Validation Helpers (`frontend/src/lib/words.ts`):**
  - Centralizes length limits, TypeScript types, `validateWordForm()`, and `validateCategoryName()` so the Add Word form, Edit Word Card form, and Category forms all enforce the exact same rules with zero duplicated code.
- **Two Main Tabs:**
  1. **`+ Add New Word`:** Form with live character counters, inline validation errors, grouped category dropdown (Fixed vs. Custom), and a buffer capacity bar.
  2. **`Categories & Saved Words`:** Drill-down navigation with clickable breadcrumbs:
     - **Level 1 — Categories:** Shows 5 fixed categories, custom category creator (`X / 5`), and custom category cards with inline **Edit** and **Delete** controls.
     - **Level 2 — List Words:** Displays all words in the chosen category with search, pagination (`9` per page), and a quick `+ Add Word Here` button.
     - **Level 3 — Word Card:** Focused card displaying the word, meaning, example sentence, timestamps, inline **Edit Word** form, and **Delete Word** confirmation.
- **Navigation Updates:**
  - Added **Word Buffer** (`/words`) to the sidebar in `frontend/src/components/PracticeShell.tsx` and the skill cards in `frontend/src/app/(practice)/welcome/page.tsx`.

---

## 5. How to Run & Test

1. Start PostgreSQL and apply the new migration:
   ```bash
   make db-up
   make migrate
   ```
2. Start backend and frontend:
   ```bash
   make dev
   ```
3. Open `http://localhost:3000/words` after logging in:
   - Add a new word in the **+ Add New Word** tab and verify live character counters and validation messages.
   - Switch to **Categories & Saved Words** to create, rename, and delete custom categories (up to 5 custom).
   - Click a category to browse its words, search/paginate, and open a **Word Card** to edit or delete the word.
