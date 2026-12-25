"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { PublicUser } from "@/lib/types";

export interface PlatformStatus {
  ai: { engine: "live" | "demo"; label: string; model: string; explanation: string };
  voice: {
    engine: string;
    label: string;
    supportsRecognition: boolean;
    supportsSynthesis: boolean;
  };
  storage: { driver: "json" | "postgres"; label: string };
  auth: { google: boolean; email: boolean; insecureSecret: boolean };
  corpus: { cases: number; chunks: number; terms: number; verifiedCases: number };
}

export type ThemeChoice = "system" | "light" | "dark";

interface AppValue {
  user: PublicUser | null;
  status: PlatformStatus | null;
  theme: ThemeChoice;
  resolvedTheme: "light" | "dark";
  setTheme: (next: ThemeChoice) => void;
  setUser: (next: PublicUser | null) => void;
  refreshUser: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AppContext = createContext<AppValue | null>(null);

const STORAGE_KEY = "benchroom-theme";

function systemPrefersDark() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolve(theme: ThemeChoice): "light" | "dark" {
  if (theme === "system") return systemPrefersDark() ? "dark" : "light";
  return theme;
}

export function AppProvider({
  children,
  initialUser,
  initialStatus,
}: {
  children: ReactNode;
  initialUser: PublicUser | null;
  initialStatus: PlatformStatus | null;
}) {
  const [user, setUser] = useState<PublicUser | null>(initialUser);
  const [status, setStatus] = useState<PlatformStatus | null>(initialStatus);
  const [theme, setThemeState] = useState<ThemeChoice>("system");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");

  // Adopt the stored choice, then the account preference, then the system.
  useEffect(() => {
    let stored: ThemeChoice | null = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === "light" || raw === "dark" || raw === "system") stored = raw;
    } catch {
      stored = null;
    }
    const preferred = initialUser?.preferences.theme ?? null;
    const next = stored ?? preferred ?? "system";
    setThemeState(next);
    const applied = resolve(next);
    setResolvedTheme(applied);
    document.documentElement.setAttribute("data-theme", applied);
  }, [initialUser?.preferences.theme]);

  // Follow the operating system while the choice is "system".
  useEffect(() => {
    if (theme !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const applied = query.matches ? "dark" : "light";
      setResolvedTheme(applied);
      document.documentElement.setAttribute("data-theme", applied);
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [theme]);

  useEffect(() => {
    if (status) return;
    let cancelled = false;
    fetch("/api/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setStatus(data as PlatformStatus);
      })
      .catch(() => {
        /* status is advisory only; the interface degrades to "unknown" */
      });
    return () => {
      cancelled = true;
    };
  }, [status]);

  const setTheme = useCallback(
    (next: ThemeChoice) => {
      setThemeState(next);
      const applied = resolve(next);
      setResolvedTheme(applied);
      document.documentElement.setAttribute("data-theme", applied);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* private browsing: the choice simply will not persist */
      }
      if (user) {
        // Persist the preference on the account as well, but never block the UI.
        fetch("/api/auth/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preferences: { theme: next } }),
        }).catch(() => {});
      }
    },
    [user],
  );

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { user: PublicUser | null };
      setUser(data.user ?? null);
    } catch {
      /* leave the current user in place */
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* the cookie is cleared server-side on the next request in any case */
    }
    setUser(null);
    window.location.href = "/";
  }, []);

  const value = useMemo<AppValue>(
    () => ({
      user,
      status,
      theme,
      resolvedTheme,
      setTheme,
      setUser,
      refreshUser,
      signOut,
    }),
    [user, status, theme, resolvedTheme, setTheme, refreshUser, signOut],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
