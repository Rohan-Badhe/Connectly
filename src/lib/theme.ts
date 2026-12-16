"use client";

export type ThemeId = "cream" | "sage" | "ocean" | "night";

export type ThemeOption = {
  id: ThemeId;
  name: string;
  note: string;
  swatch: [string, string, string];
};

export const THEMES: ThemeOption[] = [
  {
    id: "cream",
    name: "Cream",
    note: "Warm paper and soft violet",
    swatch: ["#f4f1ea", "#fffdf9", "#6c5ce7"],
  },
  {
    id: "sage",
    name: "Sage",
    note: "Quiet green, like morning tea",
    swatch: ["#eaf0e9", "#f9fcf8", "#4f8a6d"],
  },
  {
    id: "ocean",
    name: "Ocean",
    note: "Calm blue with a warm accent",
    swatch: ["#e8f0f6", "#f9fcff", "#3f86c9"],
  },
  {
    id: "night",
    name: "Night",
    note: "Soft dark for late-night talks",
    swatch: ["#0b0e16", "#1a2133", "#9484ff"],
  },
];

const STORAGE_KEY = "connectly:theme";

export function isThemeId(value: unknown): value is ThemeId {
  return value === "cream" || value === "sage" || value === "ocean" || value === "night";
}

export function readStoredTheme(): ThemeId {
  if (typeof window === "undefined") return "cream";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isThemeId(stored) ? stored : "cream";
  } catch {
    return "cream";
  }
}

export function applyTheme(theme: ThemeId) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Private mode: the theme still applies for this visit.
  }
}

/** Runs before React paints, so the saved theme never flashes the default one. */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem("${STORAGE_KEY}");if(t==="cream"||t==="sage"||t==="ocean"||t==="night"){document.documentElement.dataset.theme=t;}}catch(e){}})();`;
