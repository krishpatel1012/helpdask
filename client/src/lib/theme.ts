// Light / dark mode. The choice is saved in localStorage; with no saved choice the
// computer's setting is used. index.html applies it before React loads (no flash).
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme";

// The theme currently shown (the `dark` class on <html>).
export function currentTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

// Shows `theme` and remembers it for the next visit.
export function setTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  // Native parts (scrollbars, form controls) follow the theme too.
  root.style.colorScheme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage can be blocked (private mode); the theme still applies for this visit.
  }
}
