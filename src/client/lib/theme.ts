import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "system";

declare global {
  interface Window {
    /** From public/theme.js. */
    applyTheme: (theme: Theme) => void;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("themechange", onChange);
  return () => window.removeEventListener("themechange", onChange);
}

export const useTheme = () =>
  useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme as Theme,
  );

/** Remembered in this browser, for whoever uses it. */
export function setTheme(theme: Theme) {
  try {
    localStorage.setItem("theme", theme);
  } catch {
    // Storage is blocked, so it lasts until the page is reloaded.
  }
  window.applyTheme(theme);
}
