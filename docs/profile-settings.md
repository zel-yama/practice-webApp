# Profile & Profile Settings — Task Guide & Tech Explanation

This document explains how the **Profile & Settings** page (including the **Dark Mode** switcher) is built across **FastAPI (Python)** and **Next.js (React/TypeScript)**, with beginner-friendly Python syntax explanations.

---

## 1. Feature Overview

The `/profile` page gives logged-in users one simple place to view and manage their account:

- **Profile Overview:** Displays the user's initials avatar, full name, email address, CEFR English level badge, and join date.
- **Appearance (Dark Mode):** Lets the user switch between **Light Mode** and **Dark Mode** directly inside Profile Settings (moved out of the practice sidebar to keep navigation clean).
- **Profile Settings:** Lets the user update their **First Name**, **Last Name**, **English Level** (`A1`–`C2`), and **News Interests** (used by the Reading tab). Saving updates both PostgreSQL and the live sidebar/header state immediately.
- **Change Password:** Lets the user change their password after verifying their current password.

No new database migration was needed because all profile fields already live on the `users` table (`first_name`, `last_name`, `english_level`, `interests`, `email`, `password_hash`, `created_at`).

---

## 2. Backend Endpoints (`backend/app/api/routes/auth.py`)

Both new endpoints require a valid JWT access token (`Authorization: Bearer <token>`).

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/auth/me` | Return the logged-in user's profile (`UserRead`) |
| `PUT` | `/api/auth/me` | Update `first_name`, `last_name`, `english_level`, and `interests` (`UserProfileUpdate` → `UserRead`) |
| `PUT` | `/api/auth/me/password` | Verify `current_password` and save a hashed `new_password` (`UserPasswordUpdate` → `MessageResponse`) |

---

## 3. Python & FastAPI Syntax Explained (For Beginners)

### A. Reusable Helper Functions (`backend/app/schemas/user.py`)

To avoid duplicating the same validation logic in both `UserRegister` and `UserProfileUpdate`, we put shared logic into small private helper functions:

```python
# Remove surrounding spaces from a name field and reject blank strings.
def _clean_name_value(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("This field cannot be empty.")
    return cleaned
```

- **Leading underscore (`_clean_name_value`):** A Python convention meaning "internal helper used inside this file, not meant to be imported everywhere".
- **`value: str -> str`:** Type hints. They say `value` must be a `str` (string) and the function returns a `str`.
- **`.strip()`:** Removes spaces/newlines from the start and end of a string (e.g. `"  Alex  "` becomes `"Alex"`).
- **`if not cleaned:`:** In Python, an empty string `""` is considered `False`, so `not cleaned` is `True` when the string is empty.
- **`raise ValueError(...)`:** Throws a validation error. Pydantic catches `ValueError` inside validators and automatically returns a clean `422 Unprocessable Entity` JSON error to the frontend.

### B. Pydantic Schemas & Validators (`backend/app/schemas/user.py`)

```python
class UserPasswordUpdate(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_new_password: str = Field(min_length=8, max_length=128)

    # Ensure the new password matches confirmation and differs from the current password.
    @model_validator(mode="after")
    def validate_new_password(self) -> "UserPasswordUpdate":
        if self.new_password != self.confirm_new_password:
            raise ValueError("New passwords do not match.")
        if self.new_password == self.current_password:
            raise ValueError("New password must be different from your current password.")
        return self
```

- **`BaseModel`:** A Pydantic base class that parses incoming JSON and checks every field's type and length automatically.
- **`@field_validator("first_name", "last_name")`:** Runs on individual fields (one at a time).
- **`@model_validator(mode="after")`:** Runs *after* all individual fields are parsed, which lets you compare two fields together (like `self.new_password != self.confirm_new_password`).
- **`self`:** Refers to the current instance of `UserPasswordUpdate`, just like `this` in JavaScript/TypeScript.

### C. Updating a Row with SQLAlchemy (`backend/app/api/routes/auth.py`)

```python
# Update the logged-in user's profile fields (name, English level, and news interests) in PostgreSQL.
@router.put("/me", response_model=UserRead)
def update_current_user(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    current_user.first_name = payload.first_name
    current_user.last_name = payload.last_name
    current_user.english_level = payload.english_level
    current_user.interests = list(payload.interests)

    db.commit()
    db.refresh(current_user)
    return current_user
```

- **`@router.put("/me", response_model=UserRead)`:**
  - Registers a `PUT` route at `/api/auth/me`.
  - `response_model=UserRead` tells FastAPI to filter the returned `User` object through `UserRead`, guaranteeing `password_hash` is **never** sent to the browser.
- **`Depends(get_current_user)` & `Depends(get_db)`:**
  - FastAPI's Dependency Injection system automatically runs `get_current_user` (checks the JWT and loads the `User` row) and `get_db` (opens a database session and closes it after the request finishes).
- **`list(payload.interests)`:** Creates a fresh Python `list` so SQLAlchemy detects that the JSON column changed.
- **`db.commit()`:** Saves the modified fields to PostgreSQL (`UPDATE users SET ...`).
- **`db.refresh(current_user)`:** Reloads the latest saved values from PostgreSQL before returning the object.

---

## 4. Frontend Architecture

| File | Role |
|---|---|
| `frontend/src/lib/profile.ts` | Shared `ENGLISH_LEVELS`, `INTEREST_OPTIONS` (reused by Register and Profile pages), plus `updateUserProfile()` and `updateUserPassword()` API helpers. |
| `frontend/src/app/(practice)/profile/page.tsx` | Simple Profile & Settings page with 4 cards: Profile Overview, Appearance (Light/Dark mode), Profile Settings form, and Change Password form. |
| `frontend/src/components/PracticeShell.tsx` | Adds the **Profile** link to the sidebar, makes the sidebar user summary clickable to open `/profile`, exposes `updateUser()` in `PracticeContext`, and removes the duplicate theme button from the sidebar footer. |
| `frontend/src/app/(practice)/welcome/page.tsx` | Adds a quick `Profile & Settings →` link on the Overview card. |

### How Dark Mode Works Inside Profile Settings

The Appearance card uses React's `useSyncExternalStore` connected to `frontend/src/lib/theme.ts`:
- Calling `setTheme("light")` or `setTheme("dark")` toggles `.dark` on `<html>`, saves `"theme"` to `localStorage`, and notifies all open tabs.
- Because `frontend/src/app/globals.css` defines all colors through CSS variables, the entire app switches themes immediately.

---

## 5. How to Run & Test

1. Start PostgreSQL, backend, and frontend:
   ```bash
   make db-up
   make dev
   ```
2. Log in and click **Profile** in the sidebar (or visit `http://localhost:3000/profile`):
   - Toggle between **Light Mode** and **Dark Mode** under **Appearance** and confirm the theme updates immediately and persists on reload.
   - Change your **First Name**, **Last Name**, **English Level**, or **News Interests**, click **Save Changes**, and verify the sidebar and Reading tab reflect your changes.
   - Test **Change Password** with an incorrect current password (shows error) and with a valid current + new password (updates password in PostgreSQL).
