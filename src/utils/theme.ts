import type { ThemeMode } from "../types";

const THEME_CACHE_KEY = "downshift:theme";

export function resolveTheme(theme: ThemeMode, prefersDark: boolean): "light" | "dark" {
  if (theme === "system") {
    return prefersDark ? "dark" : "light";
  }
  return theme;
}

export function getCachedTheme(): ThemeMode {
  try {
    const saved = window.localStorage?.getItem(THEME_CACHE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return "system";
}

export function applyTheme(theme: ThemeMode): void {
  try {
    window.localStorage?.setItem(THEME_CACHE_KEY, theme);
  } catch {
    // Ignore storage access errors
  }
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const resolved = resolveTheme(theme, Boolean(prefersDark));
  document.documentElement.setAttribute("data-theme", resolved);
  document.documentElement.style.colorScheme = resolved;
}
