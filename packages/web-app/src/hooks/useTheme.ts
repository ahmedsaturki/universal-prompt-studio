/**
 * Theme Hook - Phase 9.1 Dark Mode & Visual Themes
 *
 * Handles light/dark/system theme selection with localStorage persistence
 * and automatic resolution of the `system` preference via prefers-color-scheme.
 */

import { useCallback, useEffect, useState } from "react";
import { useAnalytics } from "../analytics";

export type ThemeMode = "light" | "dark" | "system";

export interface ThemeContextValue {
  /** Current selected mode (may be 'system') */
  theme: ThemeMode;
  /** Resolved mode actually applied ('light' or 'dark') */
  resolvedTheme: "light" | "dark";
  /** Update the theme mode (persisted to localStorage) */
  setTheme: (theme: ThemeMode) => void;
  /** Toggle between light and dark based on resolved theme */
  toggleTheme: () => void;
}

const STORAGE_KEY = "prompt-studio-theme";

function getStoredTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") {
      return saved;
    }
  } catch {
    // localStorage unavailable (e.g. privacy mode) — fall through
  }
  return "system";
}

function getSystemTheme(): "light" | "dark" {
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "light";
}

function applyTheme(resolved: "light" | "dark"): void {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(resolved);
  // Keep color-scheme in sync so native controls (scrollbars, inputs) match
  root.style.colorScheme = resolved;
}

/**
 * Hook that provides theme state and toggle functionality.
 * - 'system' follows the OS prefers-color-scheme media query (live updates)
 * - 'light'/'dark' are explicit user overrides persisted to localStorage
 */
export function useTheme(): ThemeContextValue {
  const [theme, setThemeState] = useState<ThemeMode>(getStoredTheme);
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">(() =>
    getStoredTheme() === "system"
      ? getSystemTheme()
      : (getStoredTheme() as "light" | "dark"),
  );

  // Resolve and apply the theme whenever the mode changes
  useEffect(() => {
    const resolved = theme === "system" ? getSystemTheme() : theme;
    setResolvedTheme(resolved);
    applyTheme(resolved);

    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore persistence failures
    }
  }, [theme]);

  // Live-follow OS preference while in 'system' mode
  useEffect(() => {
    if (
      theme !== "system" ||
      typeof window === "undefined" ||
      !window.matchMedia
    ) {
      return;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => {
      const resolved = e.matches ? "dark" : "light";
      setResolvedTheme(resolved);
      applyTheme(resolved);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  const analytics = useAnalytics();

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    if (analytics) {
      analytics.track("theme_changed", { from: resolvedTheme, to: next });
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const resolved = prev === "system" ? getSystemTheme() : prev;
      const next = resolved === "dark" ? "light" : "dark";
      if (analytics) {
        analytics.track("theme_changed", { from: resolved, to: next });
      }
      return next;
    });
  }, []);

  return { theme, resolvedTheme, setTheme, toggleTheme };
}
