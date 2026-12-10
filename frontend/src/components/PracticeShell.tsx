"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { apiFetch } from "@/lib/api";
import {
  type AuthUser,
  clearToken,
  decodeJwtPayload,
  formatCountdown,
  getRefreshLeadSeconds,
  getRefreshToken,
  getToken,
  getTokenSecondsRemaining,
  type JwtPayload,
  refreshAuthSession,
} from "@/lib/auth";

const SIDEBAR_LINKS = [
  { href: "/welcome", label: "Overview", badge: "Home" },
  { href: "/reading", label: "Reading", badge: "News" },
  { href: "/speaking", label: "Speaking", badge: "AI" },
  { href: "/writing", label: "Writing", badge: "Syntax" },
  { href: "/listening", label: "Listening", badge: "Audio" },
] as const;

type PracticeContextValue = {
  user: AuthUser;
  token: string;
  jwtPayload: JwtPayload | null;
  secondsUntilExpiry: number | null;
  refreshLeadSeconds: number;
  hasRefreshToken: boolean;
  isRefreshing: boolean;
  refreshCount: number;
  lastRefreshedAt: string | null;
  refreshError: string | null;
  refreshSession: () => Promise<boolean>;
  logout: () => void;
};

const PracticeContext = createContext<PracticeContextValue | null>(null);

export function usePracticeUser(): PracticeContextValue {
  const context = useContext(PracticeContext);
  if (!context) {
    throw new Error("usePracticeUser must be used inside PracticeShell.");
  }
  return context;
}

export default function PracticeShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setActiveToken] = useState<string | null>(null);
  const [jwtPayload, setJwtPayload] = useState<JwtPayload | null>(null);
  const [hasRefreshToken, setHasRefreshToken] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    if (!getRefreshToken()) {
      return false;
    }

    setIsRefreshing(true);
    setRefreshError(null);

    try {
      const data = await refreshAuthSession();
      if (!isMountedRef.current) {
        return true;
      }
      setUser(data.user);
      setActiveToken(data.access_token);
      setJwtPayload(decodeJwtPayload(data.access_token));
      setHasRefreshToken(Boolean(data.refresh_token));
      setLastRefreshedAt(new Date().toISOString());
      setRefreshCount((prev) => prev + 1);
      setNowMs(Date.now());
      return true;
    } catch (err) {
      if (!isMountedRef.current) {
        return false;
      }
      const message =
        err instanceof Error ? err.message : "Could not refresh session.";
      setRefreshError(message);

      // If the current access token is already expired, force a fresh login.
      const currentToken = getToken();
      const currentPayload = currentToken ? decodeJwtPayload(currentToken) : null;
      const remaining = getTokenSecondsRemaining(currentPayload);
      if (remaining === null || remaining <= 0) {
        clearToken();
        router.replace("/login");
      }
      return false;
    } finally {
      if (isMountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, [router]);

  useEffect(() => {
    let cancelled = false;

    async function loadSession() {
      const savedToken = getToken();
      const savedRefreshToken = getRefreshToken();

      if (!savedToken && !savedRefreshToken) {
        router.replace("/login");
        return;
      }

      if (savedToken) {
        try {
          const currentUser = await apiFetch<AuthUser>("/api/auth/me", {
            headers: {
              Authorization: `Bearer ${savedToken}`,
            },
          });

          if (cancelled) {
            return;
          }

          setUser(currentUser);
          setActiveToken(savedToken);
          setJwtPayload(decodeJwtPayload(savedToken));
          setHasRefreshToken(Boolean(savedRefreshToken));
          setNowMs(Date.now());
          setIsLoading(false);
          return;
        } catch {
          // Fall through and try refreshing if we have a refresh token.
        }
      }

      if (savedRefreshToken) {
        try {
          const refreshed = await refreshAuthSession();
          if (cancelled) {
            return;
          }
          setUser(refreshed.user);
          setActiveToken(refreshed.access_token);
          setJwtPayload(decodeJwtPayload(refreshed.access_token));
          setHasRefreshToken(Boolean(refreshed.refresh_token));
          setLastRefreshedAt(new Date().toISOString());
          setRefreshCount(1);
          setNowMs(Date.now());
          setIsLoading(false);
          return;
        } catch {
          // Refresh token is also invalid or expired.
        }
      }

      clearToken();
      if (!cancelled) {
        router.replace("/login");
      }
    }

    loadSession();

    return () => {
      cancelled = true;
    };
  }, [router]);

  // Live 1-second UI countdown clock so remaining token time stays accurate.
  useEffect(() => {
    if (!jwtPayload?.exp) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [jwtPayload?.exp]);

  // Proactive auto-refresh timer: refreshes the JWT before it expires.
  useEffect(() => {
    if (!jwtPayload?.exp || !hasRefreshToken) {
      return;
    }

    const leadSeconds = getRefreshLeadSeconds(jwtPayload);
    const refreshAtMs = (jwtPayload.exp - leadSeconds) * 1000;
    const delayMs = Math.max(0, refreshAtMs - Date.now());

    const timeoutId = window.setTimeout(() => {
      void refreshSession();
    }, delayMs);

    function handleVisibilityChange() {
      if (document.visibilityState !== "visible") {
        return;
      }
      setNowMs(Date.now());
      if (Date.now() >= refreshAtMs) {
        void refreshSession();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [jwtPayload, hasRefreshToken, refreshSession]);

  function handleLogout() {
    clearToken();
    router.push("/login");
  }

  const secondsUntilExpiry = getTokenSecondsRemaining(jwtPayload, nowMs);
  const refreshLeadSeconds = getRefreshLeadSeconds(jwtPayload);

  if (isLoading || !user || !token) {
    return (
      <main className="flex flex-1 items-center justify-center bg-neutral-100 px-4 py-12 text-black">
        <div className="rounded-2xl border border-neutral-300 bg-white px-8 py-6 text-center shadow-sm">
          <p className="text-sm font-medium text-black">
            Verifying your JWT session...
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Checking your token with the backend.
          </p>
        </div>
      </main>
    );
  }

  return (
    <PracticeContext.Provider
      value={{
        user,
        token,
        jwtPayload,
        secondsUntilExpiry,
        refreshLeadSeconds,
        hasRefreshToken,
        isRefreshing,
        refreshCount,
        lastRefreshedAt,
        refreshError,
        refreshSession,
        logout: handleLogout,
      }}
    >
      <div className="flex min-h-screen flex-col bg-neutral-100 text-black md:flex-row">
        {/* Sidebar Navigation (lives in the shared layout) */}
        <aside className="flex w-full shrink-0 flex-col border-b border-neutral-200 bg-white md:sticky md:top-0 md:h-screen md:w-64 md:border-r md:border-b-0">
          {/* Brand & User Summary */}
          <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 md:block">
            <Link
              href="/"
              className="text-sm font-semibold uppercase tracking-widest text-black"
            >
              Practice WebApp
            </Link>
            <div className="mt-0 flex items-center gap-2 md:mt-3">
              <span className="truncate text-xs font-medium text-neutral-700">
                {user.first_name} {user.last_name}
              </span>
              <span className="rounded-full bg-black px-2 py-0.5 text-[11px] font-medium text-white">
                {user.english_level}
              </span>
            </div>
          </div>

          {/* Skill Navigation Links */}
          <nav
            aria-label="Practice skills sidebar"
            className="flex gap-1.5 overflow-x-auto px-3 py-3 md:flex-1 md:flex-col md:overflow-visible md:p-4"
          >
            <p className="mb-1 hidden px-3 text-[11px] font-semibold uppercase tracking-wider text-neutral-400 md:block">
              Skills
            </p>
            {SIDEBAR_LINKS.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex shrink-0 items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? "bg-black text-white"
                      : "text-neutral-700 hover:bg-neutral-100 hover:text-black"
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`hidden rounded-full px-2 py-0.5 text-[10px] font-medium md:inline-block ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-neutral-100 text-neutral-500"
                    }`}
                  >
                    {item.badge}
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* Session Timer & Logout Action */}
          <div className="space-y-3 border-t border-neutral-200 p-4">
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Token Timer
                </span>
                <span className="rounded-full border border-neutral-300 bg-white px-2 py-0.5 text-[10px] font-medium text-neutral-700">
                  {isRefreshing
                    ? "Refreshing..."
                    : hasRefreshToken
                      ? "Auto-refresh"
                      : "Manual"}
                </span>
              </div>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-black">
                {secondsUntilExpiry !== null
                  ? formatCountdown(secondsUntilExpiry)
                  : "--:--"}
              </p>
              <p className="mt-0.5 text-[11px] text-neutral-500">
                {refreshError
                  ? refreshError
                  : hasRefreshToken
                    ? `Refreshes automatically at ${formatCountdown(refreshLeadSeconds)} left`
                    : "Log in again to enable auto-refresh"}
              </p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="w-full rounded-lg border border-black bg-white px-4 py-2 text-xs font-medium text-black transition hover:bg-black hover:text-white"
            >
              Log Out
            </button>
          </div>
        </aside>

        {/* Active Page Content */}
        <main className="min-w-0 flex-1 px-4 py-8 sm:px-8">
          <div className="mx-auto w-full max-w-4xl">{children}</div>
        </main>
      </div>
    </PracticeContext.Provider>
  );
}
