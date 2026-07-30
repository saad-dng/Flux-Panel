import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type ThemeName = "dark" | "light" | "oled" | "cyberpunk" | "matrix" | "synthwave" | "glass" | "nord" | "catppuccin";

const THEMES: ThemeName[] = ["dark", "light", "oled", "cyberpunk", "matrix", "synthwave", "glass", "nord", "catppuccin"];
const STORAGE_THEME_KEY = "fluxpanel-theme";
const STORAGE_ACCENT_KEY = "fluxpanel-accent";

interface ThemeCtx {
  theme: ThemeName;
  setTheme: (t: ThemeName) => void;
  accentColor: string;
  setAccentColor: (c: string) => void;
  themes: ThemeName[];
}

const Ctx = createContext<ThemeCtx>(null!);

function getInitialTheme(): ThemeName {
  if (typeof document === "undefined") return "dark";
  const stored = localStorage.getItem(STORAGE_THEME_KEY);
  if (stored && (THEMES as string[]).includes(stored)) return stored as ThemeName;
  return "dark";
}

function getInitialAccent(): string {
  if (typeof document === "undefined") return "";
  return localStorage.getItem(STORAGE_ACCENT_KEY) || "";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeName>(getInitialTheme);
  const [accentColor, setAccentColorState] = useState<string>(getInitialAccent);

  const applyTheme = useCallback((t: ThemeName, accent: string) => {
    const root = document.documentElement;
    root.classList.remove(...THEMES);
    root.classList.add(t);
    localStorage.setItem(STORAGE_THEME_KEY, t);
    if (accent) {
      root.style.setProperty("--color-accent", accent);
      root.style.setProperty("--color-accent-bg", accent + "20");
      localStorage.setItem(STORAGE_ACCENT_KEY, accent);
    } else {
      root.style.removeProperty("--color-accent");
      root.style.removeProperty("--color-accent-bg");
      localStorage.removeItem(STORAGE_ACCENT_KEY);
    }
  }, []);

  const setTheme = useCallback((t: ThemeName) => {
    setThemeState(t);
    applyTheme(t, accentColor);
  }, [accentColor, applyTheme]);

  const setAccentColor = useCallback((c: string) => {
    setAccentColorState(c);
    applyTheme(theme, c);
  }, [theme, applyTheme]);

  useEffect(() => {
    applyTheme(theme, accentColor);
  }, []);

  return (
    <Ctx.Provider value={{ theme, setTheme, accentColor, setAccentColor, themes: THEMES }}>
      {children}
    </Ctx.Provider>
  );
}

export function useTheme() {
  return useContext(Ctx);
}
