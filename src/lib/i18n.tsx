import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { dictionaries, type Dict, type Lang } from "./dict";
import { cancerNames } from "@/data/research";

const LOCALES: Record<Lang, string> = { id: "id-ID", en: "en-GB", zh: "zh-CN" };
export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: "id", label: "Bahasa Indonesia", short: "ID" },
  { code: "en", label: "English", short: "EN" },
  { code: "zh", label: "简体中文", short: "中" },
];

type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Dict;
  f: (template: string, vars?: Record<string, string | number>) => string;
  num: (v: number | null | undefined, digits?: number) => string;
  int: (v: number | null | undefined) => string;
  pct: (v: number | null | undefined, digits?: number) => string;
  pval: (p: number) => string;
  dateTime: (iso: string) => string;
  dateShort: (iso: string) => string;
  val: (raw: string) => string;
  cancer: (code: string) => string;
  duration: (days: number | null | undefined) => string;
};

const I18nCtx = createContext<Ctx | null>(null);

function initialLang(): Lang {
  try {
    const s = localStorage.getItem("prognova.lang") as Lang | null;
    if (s && s in dictionaries) return s;
  } catch {
    /* storage unavailable */
  }
  return "id"; // Indonesian first; the user can switch at any time
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem("prognova.lang", l);
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : lang;
  }, [lang]);

  const value = useMemo<Ctx>(() => {
    const t = dictionaries[lang];
    const loc = LOCALES[lang];
    const nf = new Map<number, Intl.NumberFormat>();
    const fmt = (d: number) => {
      if (!nf.has(d)) nf.set(d, new Intl.NumberFormat(loc, { minimumFractionDigits: d, maximumFractionDigits: d }));
      return nf.get(d)!;
    };
    const intF = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 });
    const f = (template: string, vars?: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
    const num = (v: number | null | undefined, digits = 3) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : fmt(digits).format(v));
    const dur = (days: number | null | undefined) => {
      if (days === null || days === undefined || !Number.isFinite(days)) return t.common.notReached;
      if (days < 365) return `${intF.format(Math.round(days / 30.4375))} ${t.common.months}`;
      return `${fmt(1).format(days / 365.25)} ${t.common.years}`;
    };
    return {
      lang,
      setLang,
      t,
      f,
      num,
      int: (v) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : intF.format(v)),
      pct: (v, digits = 1) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : `${fmt(digits).format(v * 100)}%`),
      pval: (p: number) => (p < 0.001 ? "< 0" + (lang === "id" ? "," : ".") + "001" : fmt(p < 0.01 ? 4 : 3).format(p)),
      dateTime: (iso) => new Date(iso).toLocaleString(loc, { dateStyle: "medium", timeStyle: "short" }),
      dateShort: (iso) => new Date(iso).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric" }),
      val: (raw) => t.values[raw] ?? raw,
      cancer: (code) => cancerNames[code]?.[lang] ?? code,
      duration: dur,
    };
  }, [lang, setLang]);

  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n() {
  const c = useContext(I18nCtx);
  if (!c) throw new Error("useI18n outside provider");
  return c;
}
