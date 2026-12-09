import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Patient } from "./models/engine";

export const PAGES = ["overview", "risk", "models", "shap", "predict", "history", "datasets", "admin", "about"] as const;
export type Page = (typeof PAGES)[number];

type Ctx = {
  page: Page;
  go: (p: Page, opts?: { patient?: Patient }) => void;
  pendingPatient: Patient | null;
  takePatient: () => Patient | null;
};
const RouterCtx = createContext<Ctx | null>(null);

function fromHash(): Page {
  const raw = location.hash.replace(/^#\/?/, "").split("?")[0];
  const h = (raw === "survival" ? "risk" : raw) as Page; // old link: survival curves now live under risk factors
  return (PAGES as readonly string[]).includes(h) ? h : "overview";
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [page, setPage] = useState<Page>(fromHash);
  const [pendingPatient, setPending] = useState<Patient | null>(null);
  useEffect(() => {
    const on = () => setPage(fromHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const go = useCallback((p: Page, opts?: { patient?: Patient }) => {
    if (opts?.patient) setPending(opts.patient);
    if (location.hash !== `#/${p}`) location.hash = `/${p}`;
    setPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);
  const takePatient = useCallback(() => {
    const p = pendingPatient;
    setPending(null);
    return p;
  }, [pendingPatient]);
  return <RouterCtx.Provider value={{ page, go, pendingPatient, takePatient }}>{children}</RouterCtx.Provider>;
}

export function useRouter() {
  const c = useContext(RouterCtx);
  if (!c) throw new Error("useRouter outside provider");
  return c;
}
