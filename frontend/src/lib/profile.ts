import { apiFetch } from "@/lib/api";
import type { AuthUser } from "@/lib/auth";

export const ENGLISH_LEVELS = [
  { value: "A1", label: "A1 — Beginner" },
  { value: "A2", label: "A2 — Elementary" },
  { value: "B1", label: "B1 — Intermediate" },
  { value: "B2", label: "B2 — Upper Intermediate" },
  { value: "C1", label: "C1 — Advanced" },
  { value: "C2", label: "C2 — Proficient" },
] as const;

export const INTEREST_OPTIONS = [
  { value: "technology", label: "Technology" },
  { value: "business", label: "Business" },
  { value: "science", label: "Science" },
  { value: "sports", label: "Sports" },
  { value: "health", label: "Health" },
  { value: "entertainment", label: "Entertainment" },
  { value: "world", label: "World" },
  { value: "travel", label: "Travel" },
] as const;

export type ProfileUpdatePayload = {
  first_name: string;
  last_name: string;
  english_level: string;
  interests: string[];
};

export type PasswordUpdatePayload = {
  current_password: string;
  new_password: string;
  confirm_new_password: string;
};

export type MessageResponse = {
  message: string;
};

export function updateUserProfile(
  token: string,
  payload: ProfileUpdatePayload
): Promise<AuthUser> {
  return apiFetch<AuthUser>("/api/auth/me", {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

export function updateUserPassword(
  token: string,
  payload: PasswordUpdatePayload
): Promise<MessageResponse> {
  return apiFetch<MessageResponse>("/api/auth/me/password", {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}
