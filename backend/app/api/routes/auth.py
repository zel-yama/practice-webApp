from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_access_token,
    decode_refresh_token,
    hash_password,
    verify_password,
)
from app.db.session import get_db
from app.models.user import User
from app.schemas.user import (
    MessageResponse,
    RefreshTokenRequest,
    TokenResponse,
    UserLogin,
    UserPasswordUpdate,
    UserProfileUpdate,
    UserRead,
    UserRegister,
)

router = APIRouter()
bearer_scheme = HTTPBearer(auto_error=False)


# Helper shared by /login and /refresh to generate a fresh access + refresh token pair
# along with the safe user profile response.
def _build_token_response(user: User) -> TokenResponse:
    """Create a fresh access + refresh token pair for the given user."""
    settings = get_settings()
    access_token = create_access_token(
        user_id=user.id,
        email=user.email,
        secret_key=settings.jwt_secret_key,
        expires_minutes=settings.jwt_access_token_expire_minutes,
    )
    refresh_token = create_refresh_token(
        user_id=user.id,
        email=user.email,
        secret_key=settings.jwt_secret_key,
        expires_days=settings.jwt_refresh_token_expire_days,
    )
    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        user=UserRead.model_validate(user),
    )


# FastAPI dependency for protected routes: reads "Authorization: Bearer <token>",
# verifies the JWT access token, and loads the matching User from PostgreSQL.
def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Validate the Bearer JWT from the Authorization header and return the user."""
    auth_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if credentials is None or credentials.scheme.lower() != "bearer":
        raise auth_error

    settings = get_settings()
    try:
        payload = decode_access_token(credentials.credentials, settings.jwt_secret_key)
        user_id = int(payload["sub"])
    except (ValueError, KeyError, TypeError):
        raise auth_error

    user = db.get(User, user_id)
    if user is None:
        raise auth_error

    return user


# Register a new user: reject duplicate emails, hash the password, save to PostgreSQL,
# and return the created user without exposing password_hash.
@router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserRegister, db: Session = Depends(get_db)) -> User:
    existing_user = db.scalar(select(User).where(User.email == payload.email))
    if existing_user is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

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
    return user


# Authenticate a user by email and password, then return a new access + refresh JWT pair.
@router.post("/login", response_model=TokenResponse)
def login_user(payload: UserLogin, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    return _build_token_response(user)


# Validate a refresh token from the request body and issue a fresh access + refresh token pair
# so the frontend can keep the user logged in before the access token expires.
@router.post("/refresh", response_model=TokenResponse)
def refresh_access_token(
    payload: RefreshTokenRequest,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Exchange a valid refresh token for a fresh access and refresh token pair."""
    refresh_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired refresh token.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    settings = get_settings()
    try:
        token_payload = decode_refresh_token(
            payload.refresh_token, settings.jwt_secret_key
        )
        user_id = int(token_payload["sub"])
    except (ValueError, KeyError, TypeError):
        raise refresh_error

    user = db.get(User, user_id)
    if user is None:
        raise refresh_error

    return _build_token_response(user)


# Protected endpoint that returns the currently logged-in user's profile using get_current_user.
@router.get("/me", response_model=UserRead)
def read_current_user(current_user: User = Depends(get_current_user)) -> User:
    return current_user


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


# Verify the user's current password and save a newly hashed password to PostgreSQL.
@router.put("/me/password", response_model=MessageResponse)
def update_current_user_password(
    payload: UserPasswordUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )

    current_user.password_hash = hash_password(payload.new_password)
    db.commit()
    return MessageResponse(message="Password updated successfully.")
