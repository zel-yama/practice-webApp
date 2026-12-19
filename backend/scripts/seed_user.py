"""Seed a default user into PostgreSQL using credentials configured in backend/.env.

Usage (from backend/):
    .venv/bin/python scripts/seed_user.py
    .venv/bin/python scripts/seed_user.py --update-password
"""

import argparse
import sys
from pathlib import Path

from pydantic import ValidationError
from sqlalchemy import select

# Make sure `app` can be imported when running `python scripts/seed_user.py` from backend/.
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.models.user import User  # noqa: E402
from app.schemas.user import UserRegister  # noqa: E402


# Build and validate the seed user payload from environment settings using the UserRegister schema.
def load_seed_user_payload() -> UserRegister:
    settings = get_settings()
    return UserRegister(
        first_name=settings.seed_user_first_name,
        last_name=settings.seed_user_last_name,
        english_level=settings.seed_user_english_level,
        interests=settings.seed_user_interests,
        email=settings.seed_user_email,
        password=settings.seed_user_password,
        confirm_password=settings.seed_user_password,
    )


# Insert the seed user into PostgreSQL if missing, or optionally sync its password if it already exists.
def seed_user(payload: UserRegister, update_password: bool = False) -> tuple[str, User]:
    with SessionLocal() as db:
        existing_user = db.scalar(select(User).where(User.email == payload.email))
        if existing_user is not None:
            if update_password:
                existing_user.password_hash = hash_password(payload.password)
                db.commit()
                db.refresh(existing_user)
                return "updated", existing_user
            return "skipped", existing_user

        user = User(
            first_name=payload.first_name,
            last_name=payload.last_name,
            english_level=payload.english_level,
            interests=list(payload.interests),
            email=payload.email,
            password_hash=hash_password(payload.password),
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return "created", user


# Parse CLI flags, validate seed settings from backend/.env, and seed the user into PostgreSQL.
def main() -> None:
    parser = argparse.ArgumentParser(
        description="Seed a default user into PostgreSQL from backend/.env."
    )
    parser.add_argument(
        "--update-password",
        action="store_true",
        help="Update the existing user's password hash if the email is already in the database.",
    )
    args = parser.parse_args()

    try:
        payload = load_seed_user_payload()
    except ValidationError as exc:
        print(f"[ERROR] Invalid seed user settings in backend/.env:\n{exc}", file=sys.stderr)
        sys.exit(1)

    status, user = seed_user(payload, update_password=args.update_password)
    if status == "created":
        print(f"[OK] Seeded user #{user.id}: {user.email} ({user.english_level})")
    elif status == "updated":
        print(f"[OK] Updated password for existing user #{user.id}: {user.email}")
    else:
        print(f"[SKIP] User already exists (#{user.id}): {user.email}")


if __name__ == "__main__":
    main()
