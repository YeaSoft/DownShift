import type { ThemeMode } from "../types";

export function resolveTheme(theme: ThemeMode, prefersDark: boolean): "light" | "dark" {
  if (theme === "system") {
    return prefersDark ? "dark" : "light";
  }
  return theme;
}

export function applyTheme(theme: ThemeMode): void {
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const resolved = resolveTheme(theme, Boolean(prefersDark));
  document.documentElement.setAttribute("data-theme", resolved);
}
