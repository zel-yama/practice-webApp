from datetime import datetime
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

EnglishLevel = Literal["A1", "A2", "B1", "B2", "C1", "C2"]

InterestTopic = Literal[
    "technology",
    "business",
    "science",
    "sports",
    "health",
    "entertainment",
    "world",
    "travel",
]

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


# Remove surrounding spaces from a name field and reject blank strings.
def _clean_name_value(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("This field cannot be empty.")
    return cleaned


# Remove duplicate interest topics while keeping the user's original selection order.
def _deduplicate_interest_values(value: list[InterestTopic]) -> list[InterestTopic]:
    unique_interests = list(dict.fromkeys(value))
    if not unique_interests:
        raise ValueError("Please select at least one interest.")
    return unique_interests


class UserRegister(BaseModel):
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    english_level: EnglishLevel
    interests: list[InterestTopic] = Field(min_length=1, max_length=8)
    email: str = Field(max_length=255)
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)

    # Remove surrounding spaces from first_name / last_name and reject blank strings.
    @field_validator("first_name", "last_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        return _clean_name_value(value)

    # Remove duplicate interest topics while keeping the user's original selection order.
    @field_validator("interests")
    @classmethod
    def deduplicate_interests(cls, value: list[InterestTopic]) -> list[InterestTopic]:
        return _deduplicate_interest_values(value)

    # Normalize the email (trim spaces + lowercase) and verify it matches a basic email format.
    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not EMAIL_PATTERN.match(cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned

    # Check that `password` and `confirm_password` are identical before allowing registration.
    @model_validator(mode="after")
    def passwords_must_match(self) -> "UserRegister":
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self


class UserRead(BaseModel):
    id: int
    first_name: str
    last_name: str
    english_level: EnglishLevel
    interests: list[str]
    email: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UserLogin(BaseModel):
    email: str = Field(max_length=255)
    password: str = Field(min_length=1, max_length=128)

    # Normalize the login email (trim spaces + lowercase) and check basic email syntax.
    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not EMAIL_PATTERN.match(cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(min_length=1)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserRead


class UserProfileUpdate(BaseModel):
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    english_level: EnglishLevel
    interests: list[InterestTopic] = Field(min_length=1, max_length=8)

    # Remove surrounding spaces from first_name / last_name and reject blank strings.
    @field_validator("first_name", "last_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        return _clean_name_value(value)

    # Remove duplicate interest topics while keeping the user's original selection order.
    @field_validator("interests")
    @classmethod
    def deduplicate_interests(cls, value: list[InterestTopic]) -> list[InterestTopic]:
        return _deduplicate_interest_values(value)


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


class MessageResponse(BaseModel):
    message: str
