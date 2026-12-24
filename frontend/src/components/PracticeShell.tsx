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
  getRefreshLeadSeconds,
  getRefreshToken,
  getToken,
  getTokenSecondsRemaining,
  type JwtPayload,
  refreshAuthSession,
} from "@/lib/auth";

const SIDEBAR_LINKS = [
  { href: "/welcome", label: "Overview", badge: "Home" },
  { href: "/words", label: "Word Buffer", badge: "Vocab" },
  { href: "/games", label: "Word Games", badge: "Play" },
  { href: "/reading", label: "Reading", badge: "News" },
  { href: "/speaking", label: "Speaking", badge: "AI" },
  { href: "/writing", label: "Writing", badge: "Syntax" },
  { href: "/listening", label: "Listening", badge: "Audio" },
] as const;

type PracticeContextValue = {
  user: AuthUser;
  token: string;
  jwtPayload: JwtPayload | null;
  updateUser: (updatedUser: AuthUser) => void;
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

    try {
      const data = await refreshAuthSession();
      if (!isMountedRef.current) {
        return true;
      }
      setUser(data.user);
      setActiveToken(data.access_token);
      setJwtPayload(decodeJwtPayload(data.access_token));
      setHasRefreshToken(Boolean(data.refresh_token));
      return true;
    } catch {
      if (!isMountedRef.current) {
        return false;
      }

      // If the current access token is already expired, force a fresh login.
      const currentToken = getToken();
      const currentPayload = currentToken ? decodeJwtPayload(currentToken) : null;
      const remaining = getTokenSecondsRemaining(currentPayload);
      if (remaining === null || remaining <= 0) {
        clearToken();
        router.replace("/login");
      }
      return false;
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

  // Silent background auto-refresh timer: refreshes the JWT before it expires.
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

  if (isLoading || !user || !token) {
    return (
      <main className="flex flex-1 items-center justify-center bg-page px-4 py-12 text-fg">
        <div className="rounded-2xl border border-line bg-surface px-8 py-6 text-center shadow-sm">
          <p className="text-sm font-medium text-fg">
            Verifying your JWT session...
          </p>
          <p className="mt-1 text-xs text-fg-subtle">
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
        updateUser: setUser,
        logout: handleLogout,
      }}
    >
      <div className="flex min-h-screen flex-col bg-page text-fg md:flex-row">
        {/* Sidebar Navigation (lives in the shared layout) */}
        <aside className="flex w-full shrink-0 flex-col border-b border-line-subtle bg-surface md:sticky md:top-0 md:h-screen md:w-64 md:border-r md:border-b-0">
          {/* Brand & User Summary */}
          <div className="flex items-center justify-between border-b border-line-subtle px-5 py-4 md:block">
            <Link
              href="/"
              className="text-sm font-semibold uppercase tracking-widest text-fg"
            >
              Practice WebApp
            </Link>
            <Link
              href="/profile"
              className="mt-0 flex items-center gap-2 rounded-lg transition hover:opacity-80 md:mt-3"
              title="Open Profile & Settings"
            >
              <span className="truncate text-xs font-medium text-fg-secondary">
                {user.first_name} {user.last_name}
              </span>
              <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-fg">
                {user.english_level}
              </span>
            </Link>
          </div>

          {/* Skill Navigation Links */}
          <nav
            aria-label="Practice skills sidebar"
            className="flex gap-1.5 overflow-x-auto px-3 py-3 md:flex-1 md:flex-col md:overflow-visible md:p-4"
          >
            <p className="mb-1 hidden px-3 text-[11px] font-semibold uppercase tracking-wider text-fg-faint md:block">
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
                      ? "bg-accent text-accent-fg"
                      : "text-fg-secondary hover:bg-surface-muted hover:text-fg"
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`hidden rounded-full px-2 py-0.5 text-[10px] font-medium md:inline-block ${
                      isActive
                        ? "bg-accent-badge text-accent-fg"
                        : "bg-surface-muted text-fg-subtle"
                    }`}
                  >
                    {item.badge}
                  </span>
                </Link>
              );
            })}

            <p className="mt-4 mb-1 hidden px-3 text-[11px] font-semibold uppercase tracking-wider text-fg-faint md:block">
              Account
            </p>
            <Link
              href="/profile"
              aria-current={pathname === "/profile" ? "page" : undefined}
              className={`flex shrink-0 items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                pathname === "/profile"
                  ? "bg-accent text-accent-fg"
                  : "text-fg-secondary hover:bg-surface-muted hover:text-fg"
              }`}
            >
              <span>Profile</span>
              <span
                className={`hidden rounded-full px-2 py-0.5 text-[10px] font-medium md:inline-block ${
                  pathname === "/profile"
                    ? "bg-accent-badge text-accent-fg"
                    : "bg-surface-muted text-fg-subtle"
                }`}
              >
                Settings
              </span>
            </Link>
          </nav>

          {/* Footer Logout Action */}
          <div className="border-t border-line-subtle p-4">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full rounded-lg border border-line-strong bg-surface px-4 py-2 text-xs font-medium text-fg transition hover:bg-accent hover:text-accent-fg"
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
