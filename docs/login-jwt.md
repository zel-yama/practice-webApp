# JWT Login & Demo Welcome Page — Task Guide & Tech Explanation

This document explains everything built for the **JWT Login & Demo Welcome Page** task (backend + frontend), how **JWT (JSON Web Tokens)** work under the hood, and how to test the flow end-to-end.

---

## 1. What Was Built

- **Backend Endpoints:**
  - `POST /api/auth/login` — verifies email & password and returns a signed **JWT access token** + user profile.
  - `GET /api/auth/me` — protected endpoint that reads `Authorization: Bearer <token>`, verifies the JWT, and returns the logged-in user.
- **Frontend Pages:**
  - `/login` — monochrome login form (`frontend/src/app/login/page.tsx`) that requests a JWT, saves it in `localStorage`, and redirects to `/welcome`.
  - `/welcome` — protected demo welcome page (`frontend/src/app/welcome/page.tsx`) that verifies the JWT against `GET /api/auth/me`, displays the user's profile, lets you inspect the decoded JWT payload, shows demo practice mode cards, and supports **Log Out**.
- **Navigation Updates:**
  - Added **Log In** links to the landing page (`/`) header/footer and to the registration page (`/register`).

### End-to-End Authentication Flow

```text
Browser (/login)
   │  1. User enters email & password and clicks "Log In"
   ▼
POST /api/auth/login (FastAPI)
   │  2. Looks up user by email in PostgreSQL
   │  3. Verifies password against stored scrypt hash
   │  4. Creates HS256-signed JWT (sub, email, iat, exp)
   ◀── 200 OK { access_token, token_type: "bearer", user } ──┘
   │
   │  5. Frontend saves JWT in localStorage and navigates to /welcome
   ▼
Browser (/welcome)
   │  6. Sends GET /api/auth/me with header:
   │     Authorization: Bearer <access_token>
   ▼
GET /api/auth/me (FastAPI + get_current_user dependency)
   │  7. Verifies JWT signature & expiration, loads user from DB
   ◀── 200 OK { id, first_name, last_name, english_level, interests, email } ──┘
   │
   ▼
Welcome page displays user profile + demo workspace (or redirects to /login on 401)
```

---

## 2. How JWT (JSON Web Token) Works

A **JWT** is a compact, URL-safe string made of **three Base64URL-encoded parts separated by dots (`.`):**

```text
<Header>.<Payload>.<Signature>
```

1. **Header** — describes the token type and signing algorithm:
   ```json
   { "alg": "HS256", "typ": "JWT" }
   ```
2. **Payload (Claims)** — holds data about the user and token lifetime:
   ```json
   {
     "sub": "1",
     "email": "you@example.com",
     "iat": 1765112800,
     "exp": 1765116400
   }
   ```
   - `sub` (*subject*): the user's ID in PostgreSQL.
   - `iat` (*issued at*): Unix timestamp when the token was created.
   - `exp` (*expiration*): Unix timestamp when the token expires (default: 60 minutes).
3. **Signature** — computed with `HMAC-SHA256(header.payload, JWT_SECRET_KEY)`:
   - Anyone can **decode** the header and payload (they are Base64, not encrypted), so never put passwords or secrets inside a JWT payload!
   - Nobody can **modify** the payload (for example, changing `sub` to another user's ID) without knowing `JWT_SECRET_KEY`, because the backend recalculates the signature on every request and rejects any mismatch.

> **Why Python standard library (`hmac`, `hashlib`, `base64`, `json`)?**
> Just like `hash_password` uses Python's built-in `hashlib.scrypt`, writing standard RFC 7519 HS256 JWT creation and verification in `backend/app/core/security.py` keeps dependencies minimal and makes every step visible for learning. In larger production apps, libraries like `PyJWT` implement this exact same format.

---

## 3. Backend Files Explained

### A. Configuration — `backend/app/core/config.py` & `backend/.env.example`
Added three settings loaded from `.env`:
- `JWT_SECRET_KEY`: secret string used to sign and verify tokens (always use a strong random secret in production).
- `JWT_ALGORITHM`: `"HS256"` (HMAC with SHA-256).
- `JWT_ACCESS_TOKEN_EXPIRE_MINUTES`: `60` (tokens expire after 1 hour).

### B. Security Helpers — `backend/app/core/security.py`
- `verify_password(password, stored_hash)`: checks the plain-text login password against the salted `scrypt` hash stored in PostgreSQL using constant-time comparison (`hmac.compare_digest`).
- `create_access_token(user_id, email, secret_key, expires_minutes)`: builds and signs a standard HS256 JWT.
- `decode_access_token(token, secret_key)`: validates token structure, algorithm, HMAC signature, and expiration (`exp`), raising `ValueError` if anything is invalid.

### C. Pydantic Schemas — `backend/app/schemas/user.py`
- `UserLogin`: normalizes and validates `email`, requires non-empty `password`.
- `TokenResponse`: returns `access_token`, `token_type` (`"bearer"`), and safe `user` data (`UserRead`).

### D. Auth Routes — `backend/app/api/routes/auth.py`
- `get_current_user`: a reusable FastAPI dependency using `HTTPBearer(auto_error=False)`. Any future protected route (such as Writing Notes, Speaking, or News) can simply add `current_user: User = Depends(get_current_user)`.
- `POST /api/auth/login`: returns `200 OK` with the JWT on valid credentials, or `401 Unauthorized` with `"Invalid email or password."` (deliberately generic so attackers cannot guess which emails exist).
- `GET /api/auth/me`: returns the authenticated user's profile (`UserRead`).

---

## 4. Frontend Files Explained

### A. Auth Storage Utility — `frontend/src/lib/auth.ts`
- Centralizes `localStorage` helpers (`getToken`, `setToken`, `clearToken`), shared TypeScript types (`AuthUser`, `LoginResponse`), and `decodeJwtPayload` for inspecting claims on the demo welcome page.

### B. Login Page — `frontend/src/app/login/page.tsx`
- Sends `POST /api/auth/login` via `apiFetch`.
- Stores the returned `access_token` and navigates to `/welcome` with Next.js `useRouter().push("/welcome")`.

### C. Demo Welcome Page — `frontend/src/app/welcome/page.tsx`
- On load, checks `localStorage` for a token and calls `GET /api/auth/me` with `Authorization: Bearer <token>`.
- If the token is missing, invalid, or expired, clears it and redirects back to `/login`.
- Displays the user's name, email, English level, chosen interests, an expandable **Inspect JWT** viewer, demo practice mode cards, and a **Log Out** button.

---

## 5. How to Try It Now

1. Make sure PostgreSQL is running and migrations are applied:
   ```bash
   make db-up
   make migrate
   ```
2. Start both servers:
   ```bash
   make dev
   ```
3. Open `http://localhost:3000/register` (if you don't have an account yet) and create an account.
4. Go to `http://localhost:3000/login`, enter your email and password, and click **Log In**.
5. You will land on `http://localhost:3000/welcome`, see your profile loaded via JWT, inspect your token, and test **Log Out**.
6. You can also test `GET /api/auth/me` directly in FastAPI Swagger UI at `http://localhost:8000/docs` using the **Authorize** button.
