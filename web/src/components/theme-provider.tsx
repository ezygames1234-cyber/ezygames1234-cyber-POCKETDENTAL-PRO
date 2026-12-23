"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type ClinicTheme = "citrus" | "spectrum" | "navy";

type ThemeContextValue = {
  theme: ClinicTheme;
  setTheme: (theme: ClinicTheme) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: "citrus",
  setTheme: () => undefined,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ClinicTheme>("citrus");

  useEffect(() => {
    const saved = window.localStorage.getItem("pocketdental-theme");
    const initial: ClinicTheme = saved === "spectrum" || saved === "navy" ? saved : "citrus";
    setThemeState(initial);
    document.documentElement.dataset.theme = initial;
  }, []);

  const setTheme = useCallback((next: ClinicTheme) => {
    setThemeState(next);
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem("pocketdental-theme", next);
  }, []);

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useClinicTheme() {
  return useContext(ThemeContext);
}
