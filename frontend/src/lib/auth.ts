import { apiFetch } from "@/lib/api";

const TOKEN_STORAGE_KEY = "practice_webapp_access_token";
const REFRESH_TOKEN_STORAGE_KEY = "practice_webapp_refresh_token";
const MAX_REFRESH_LEAD_SECONDS = 60;
const MIN_REFRESH_LEAD_SECONDS = 5;

export type AuthUser = {
  id: number;
  first_name: string;
  last_name: string;
  english_level: string;
  interests: string[];
  email: string;
  created_at: string;
};

export type LoginResponse = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: AuthUser;
};

export type JwtPayload = {
  sub?: string;
  email?: string;
  type?: string;
  iat?: number;
  exp?: number;
};

export function getToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setToken(token: string): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return window.localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
}

export function setRefreshToken(token: string): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, token);
}

export function setAuthTokens(accessToken: string, refreshToken: string): void {
  setToken(accessToken);
  setRefreshToken(refreshToken);
}

export function clearToken(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
}

export function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) {
      return null;
    }
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    return JSON.parse(json) as JwtPayload;
  } catch {
    return null;
  }
}

export function getTokenSecondsRemaining(
  payload: JwtPayload | null,
  nowMs: number = Date.now()
): number | null {
  if (!payload?.exp) {
    return null;
  }
  return Math.max(0, Math.floor(payload.exp - nowMs / 1000));
}

export function getRefreshLeadSeconds(payload: JwtPayload | null): number {
  if (!payload?.exp || !payload?.iat) {
    return MAX_REFRESH_LEAD_SECONDS;
  }
  const lifetimeSeconds = payload.exp - payload.iat;
  if (lifetimeSeconds <= MIN_REFRESH_LEAD_SECONDS) {
    return 1;
  }
  return Math.min(
    MAX_REFRESH_LEAD_SECONDS,
    Math.max(MIN_REFRESH_LEAD_SECONDS, Math.floor(lifetimeSeconds * 0.2))
  );
}

export function formatCountdown(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const pad = (value: number) => String(value).padStart(2, "0");

  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

let inFlightRefresh: Promise<LoginResponse> | null = null;

export async function refreshAuthSession(): Promise<LoginResponse> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    throw new Error("Missing refresh token.");
  }

  inFlightRefresh = apiFetch<LoginResponse>("/api/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refresh_token: refreshToken }),
  })
    .then((data) => {
      setAuthTokens(data.access_token, data.refresh_token);
      return data;
    })
    .finally(() => {
      inFlightRefresh = null;
    });

  return inFlightRefresh;
}
