# Frontend Token Refresh Timer — Task Guide & Tech Explanation

This document explains how **automatic JWT refresh** and the **live frontend session timer** work together so a logged-in user's token refreshes automatically before it expires.

---

## 1. Why Access Tokens + Refresh Tokens?

A single JWT access token has a short lifetime (default: **60 minutes**) so that if it is ever leaked, it stops working quickly. However, forcing a user to log in every hour interrupts practice sessions.

The standard solution uses **two tokens**:

1. **Access Token (`type: "access"`)** — short-lived (default `60` minutes). Sent on protected API calls like `GET /api/auth/me`.
2. **Refresh Token (`type: "refresh"`)** — longer-lived (default `7` days). Used **only** with `POST /api/auth/refresh` to obtain a fresh access + refresh token pair before the access token expires.

```text
Browser (PracticeShell)
   │  1. Reads `exp` from the decoded access token
   │  2. Runs a 1-second UI countdown timer (`MM:SS`)
   │  3. Schedules `setTimeout` before `exp` (e.g., 60s left, or 20% left for short tokens)
   ▼
POST /api/auth/refresh  { "refresh_token": "<refresh_token>" }
   │  4. FastAPI verifies signature, expiry, and `type == "refresh"`
   │  5. Loads user from PostgreSQL and issues a fresh access + refresh token pair
   ◀── 200 OK { access_token, refresh_token, token_type: "bearer", user } ──┘
   │
   │  6. Frontend saves the new tokens and resets the timer automatically
   ▼
Session continues without expiring!
```

---

## 2. Backend Changes

- **`backend/app/core/config.py`** & **`backend/.env.example`**:
  - Added `JWT_REFRESH_TOKEN_EXPIRE_DAYS=7`.
- **`backend/app/core/security.py`**:
  - Refactored shared JWT creation into `_create_token(...)` with a `"type"` claim (`"access"` or `"refresh"`).
  - Added `create_refresh_token(...)` and `decode_refresh_token(...)`.
  - Updated `decode_access_token(...)` to reject refresh tokens (so a refresh token cannot be used on protected routes, and an access token cannot be used on `/api/auth/refresh`).
- **`backend/app/schemas/user.py`**:
  - Added `RefreshTokenRequest` (`refresh_token: str`).
  - Added `refresh_token: str` to `TokenResponse`.
- **`backend/app/api/routes/auth.py`**:
  - Updated `POST /api/auth/login` to return both `access_token` and `refresh_token`.
  - Added `POST /api/auth/refresh` to verify a refresh token and issue a fresh token pair.

---

## 3. Frontend Changes

- **`frontend/src/lib/auth.ts`**:
  - Stores both access and refresh tokens in `localStorage` (`setAuthTokens`, `getRefreshToken`, `clearToken`).
  - Adds `refreshAuthSession()` which calls `POST /api/auth/refresh` and deduplicates concurrent refresh calls using a shared in-flight promise.
  - Adds countdown helpers:
    - `getTokenSecondsRemaining(payload, nowMs)` — computes exact remaining seconds from `exp` so the timer never drifts.
    - `getRefreshLeadSeconds(payload)` — chooses when to auto-refresh (60 seconds before expiry, or 20% of token lifetime when testing with short lifetimes like 1 minute).
    - `formatCountdown(totalSeconds)` — formats seconds as `MM:SS` (or `HH:MM:SS`).
- **`frontend/src/app/login/page.tsx`**:
  - Saves both `access_token` and `refresh_token` on login.
- **`frontend/src/components/PracticeShell.tsx`**:
  - On initial load, if the access token expired while the tab was closed, automatically tries `refreshAuthSession()` before redirecting to `/login`.
  - Runs a 1-second `setInterval` for the live countdown display in the sidebar.
  - Schedules a `setTimeout` to call `refreshSession()` automatically before `exp`, and also checks on `document` `visibilitychange` (when you switch back to a backgrounded tab).
  - Exposes timer state and `refreshSession()` via `usePracticeUser()`.
- **`frontend/src/app/(practice)/welcome/page.tsx`**:
  - Displays live **Time Until Expiry**, **Auto-Refresh Trigger**, **Refreshes This Session**, and a **Refresh Token Now** button inside the JWT Session Status card.

---

## 4. How to Test the Auto-Refresh Timer Quickly

1. Temporarily set a short access token lifetime in `backend/.env`:
   ```env
   JWT_ACCESS_TOKEN_EXPIRE_MINUTES=1
   ```
2. Restart the backend (`make dev`) and log in at `http://localhost:3000/login`.
3. Watch the **Token Timer** in the sidebar (and on `/welcome`) count down from `01:00`.
4. At `00:12` remaining (20% of 60 seconds), the frontend automatically calls `POST /api/auth/refresh`, updates the JWT in `localStorage`, increments the refresh counter, and resets the timer back to `01:00` without logging you out.
5. You can also click **Refresh Token Now** on `/welcome` at any time to trigger an immediate refresh.
6. Set `JWT_ACCESS_TOKEN_EXPIRE_MINUTES=60` back when done testing.
