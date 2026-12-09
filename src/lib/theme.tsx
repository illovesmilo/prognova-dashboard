import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type ThemePref = "light" | "dark" | "system";
type Ctx = { pref: ThemePref; resolved: "light" | "dark"; setPref: (p: ThemePref) => void; toggle: () => void };
const ThemeCtx = createContext<Ctx | null>(null);

const mq = () => window.matchMedia("(prefers-color-scheme: dark)");

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(() => {
    try {
      return (localStorage.getItem("prognova.theme") as ThemePref) || "system";
    } catch {
      return "system";
    }
  });
  const [systemDark, setSystemDark] = useState(() => mq().matches);
  useEffect(() => {
    const m = mq();
    const on = () => setSystemDark(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  const resolved = pref === "system" ? (systemDark ? "dark" : "light") : pref;
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("theme-switching");
    root.classList.toggle("dark", resolved === "dark");
    const id = window.setTimeout(() => root.classList.remove("theme-switching"), 300);
    return () => window.clearTimeout(id);
  }, [resolved]);
  const setPref = (p: ThemePref) => {
    setPrefState(p);
    try {
      localStorage.setItem("prognova.theme", p);
    } catch {
      /* ignore */
    }
  };
  return <ThemeCtx.Provider value={{ pref, resolved, setPref, toggle: () => setPref(resolved === "dark" ? "light" : "dark") }}>{children}</ThemeCtx.Provider>;
}

export function useTheme() {
  const c = useContext(ThemeCtx);
  if (!c) throw new Error("useTheme outside provider");
  return c;
}
