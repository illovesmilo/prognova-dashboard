import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BookOpenText,
  CaretDown,
  ChartBarHorizontal,
  ClockCounterClockwise,
  Database,
  Desktop,
  Gauge,
  HardDrives,
  List,
  Moon,
  Scales,
  ShieldCheck,
  SidebarSimple,
  SignOut,
  SquaresFour,
  Stethoscope,
  Sun,
  X,
  FileHtml,
} from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import { useI18n, LANGS } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { useStore } from "@/lib/store";
import { useRouter, type Page } from "@/lib/router";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/common/bits";
import { useToast } from "@/components/common/toast";

type NavItem = { page: Page; icon: Icon };
type NavGroup = { key: "groupMain" | "groupResearch" | "groupClinic" | "groupData" | "groupAdmin"; items: NavItem[]; admin?: boolean };

// Mirrors the proposal: the clinical dashboard (input covariates -> S(t)) first,
// then one page per research question, then the extra dataset tool.
const NAV: NavGroup[] = [
  { key: "groupMain", items: [{ page: "overview", icon: SquaresFour }] },
  {
    key: "groupClinic",
    items: [
      { page: "predict", icon: Stethoscope },
      { page: "history", icon: ClockCounterClockwise },
    ],
  },
  {
    key: "groupResearch",
    items: [
      { page: "risk", icon: Scales },
      { page: "models", icon: Gauge },
      { page: "shap", icon: ChartBarHorizontal },
    ],
  },
  { key: "groupData", items: [{ page: "datasets", icon: Database }] },
  { key: "groupAdmin", items: [{ page: "admin", icon: ShieldCheck }], admin: true },
];

function NavContent({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { t } = useI18n();
  const { me, mode, settings } = useStore();
  const { page, go } = useRouter();
  const groups = me?.role === "patient" ? [{ key: "groupMain" as const, items: [{ page: "predict" as Page, icon: NAV[1].items[0].icon }, { page: "history" as Page, icon: NAV[1].items[1].icon }] }] : NAV.filter((g) => !g.admin || me?.role === "admin");
  const item = (it: NavItem) => {
    const active = page === it.page;
    const I = it.icon;
    return (
      <button
        key={it.page}
        onClick={() => {
          go(it.page);
          onNavigate?.();
        }}
        title={collapsed ? t.nav[it.page] : undefined}
        className={cn(
          "group relative flex h-9 w-full items-center gap-3 rounded-[8px] px-2.5 text-[14px] font-medium transition-colors",
          active ? "text-ink" : "text-ink-3 hover:bg-surface-2 hover:text-ink-2",
          collapsed && "justify-center px-0",
        )}
        aria-current={active ? "page" : undefined}
      >
        {active && (
          <motion.span
            layoutId={`nav-active-${collapsed ? "c" : "e"}`}
            className="absolute inset-0 rounded-[8px] bg-surface-3"
            transition={{ type: "spring", stiffness: 500, damping: 40 }}
          />
        )}
        <I size={18} weight={active ? "bold" : "regular"} className="relative shrink-0" />
        {!collapsed && <span className="relative truncate">{t.nav[it.page]}</span>}
      </button>
    );
  };
  return (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-14 items-center gap-2.5 px-4", collapsed && "justify-center px-0")}>
        <Logo size={28} />
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <div className="text-[15px] font-semibold text-ink">PROGNOVA</div>
            <div className="truncate text-[12px] text-ink-3">{t.app.tagline}</div>
          </div>
        )}
      </div>
      {!collapsed && (
        <div className="mx-5 mb-4 truncate text-[12px] text-ink-3" title={settings.hospital}>
          {settings.hospital}
        </div>
      )}
      <nav className="flex-1 space-y-4 overflow-y-auto px-3 pb-3">
        {groups.map((g) => (
          <div key={g.key}>
            {g.key === "groupMain" ? null : !collapsed ? <div className="mb-1 px-2.5 text-[12px] font-medium text-ink-4">{t.nav[g.key]}</div> : <div className="mx-auto mb-1.5 h-px w-6 bg-line" />}
            <div className="space-y-0.5">{g.items.map(item)}</div>
          </div>
        ))}
      </nav>
      <div className="space-y-1 border-t border-line px-3 py-3">
        {item({ page: "about", icon: BookOpenText })}
        <div
          className={cn("flex items-center gap-2 rounded-[8px] px-2.5 py-2 text-[12px] text-ink-3", collapsed && "justify-center px-0")}
          title={mode === "server" ? t.app.modeServerHint : t.app.modeFileHint}
        >
          {mode === "server" ? <HardDrives size={15} /> : <FileHtml size={15} />}
          {!collapsed && <span className="truncate">{mode === "server" ? t.app.modeServer : t.app.modeFile}</span>}
          
        </div>
      </div>
    </div>
  );
}

function useClickAway(ref: React.RefObject<HTMLElement | null>, on: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && on();
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, on, active]);
}

function LangMenu() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickAway(ref, () => setOpen(false), open);
  const cur = LANGS.find((l) => l.code === lang)!;
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-9 items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-medium text-ink-2 hover:bg-surface-2"
        aria-label={t.topbar.language}
        aria-expanded={open}
      >
        <span className="num grid h-5 min-w-6 place-items-center rounded-md border border-line px-1 text-[12px] font-semibold">{cur.short}</span>
        <span className="hidden md:inline">{cur.label}</span>
        <CaretDown size={12} className="text-ink-3" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="absolute right-0 z-40 mt-1.5 w-48 rounded-[12px] border border-line bg-surface p-1 shadow-pop"
          >
            {LANGS.map((l) => (
              <button
                key={l.code}
                onClick={() => {
                  setLang(l.code);
                  setOpen(false);
                }}
                className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-surface-2", l.code === lang ? "text-ink" : "text-ink-2")}
              >
                <span className="num grid h-5 min-w-6 place-items-center rounded-md border border-line px-1 text-[12px] font-semibold">{l.short}</span>
                {l.label}
                {l.code === lang && <span className="ml-auto size-1.5 rounded-full bg-accent" />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ThemeMenu() {
  const { pref, setPref, resolved } = useTheme();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickAway(ref, () => setOpen(false), open);
  const opts = [
    { v: "light" as const, label: t.topbar.light, I: Sun },
    { v: "dark" as const, label: t.topbar.dark, I: Moon },
    { v: "system" as const, label: t.topbar.system, I: Desktop },
  ];
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="grid size-9 place-items-center rounded-[8px] text-ink-2 hover:bg-surface-2" aria-label={t.topbar.theme}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={resolved}
            initial={{ rotate: -40, opacity: 0, scale: 0.6 }}
            animate={{ rotate: 0, opacity: 1, scale: 1 }}
            exit={{ rotate: 40, opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.2 }}
          >
            {resolved === "dark" ? <Moon size={18} /> : <Sun size={18} />}
          </motion.span>
        </AnimatePresence>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="absolute right-0 z-40 mt-1.5 w-44 rounded-[12px] border border-line bg-surface p-1 shadow-pop"
          >
            {opts.map(({ v, label, I }) => (
              <button
                key={v}
                onClick={() => {
                  setPref(v);
                  setOpen(false);
                }}
                className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] hover:bg-surface-2", pref === v ? "text-ink" : "text-ink-2")}
              >
                <I size={16} />
                {label}
                {pref === v && <span className="ml-auto size-1.5 rounded-full bg-accent" />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function UserMenu() {
  const { me, logout } = useStore();
  const { t } = useI18n();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickAway(ref, () => setOpen(false), open);
  if (!me) return null;
  const initials = me.name
    .replace(/^(dr\.|drg\.)\s*/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex h-9 items-center gap-2 rounded-[8px] pl-1 pr-2 hover:bg-surface-2" aria-expanded={open}>
        <span className={cn("grid size-7 place-items-center rounded-lg text-[12px] font-semibold", me.role === "admin" ? "bg-ink text-bg" : "brand-fill text-white")}>{initials}</span>
        <span className="hidden text-left leading-tight lg:block">
          <span className="block max-w-[150px] truncate text-[13px] font-medium text-ink">{me.name}</span>
          <span className="block text-[12px] text-ink-3">{t.roles[me.role]}</span>
        </span>
        <CaretDown size={12} className="text-ink-3" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="absolute right-0 z-40 mt-1.5 w-64 rounded-[12px] border border-line bg-surface p-1 shadow-pop"
          >
            <div className="px-3 py-2.5">
              <div className="text-[12px] text-ink-3">{t.topbar.signedInAs}</div>
              <div className="text-[14px] font-medium text-ink">{me.name}</div>
              <div className="text-[12px] text-ink-3">
                @{me.username} · {t.roles[me.role]}
              </div>
              {me.unit && <div className="mt-0.5 text-[12px] text-ink-3">{me.unit}</div>}
            </div>
            <div className="my-1 h-px bg-line" />
            <button
              onClick={() => {
                logout();
                toast(t.toast.loggedOut, "info");
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-critical hover:bg-critical-soft"
            >
              <SignOut size={16} />
              {t.topbar.logout}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { page } = useRouter();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("prognova.sidebar") === "1";
    } catch {
      return false;
    }
  });
  const [drawer, setDrawer] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem("prognova.sidebar", collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [collapsed]);
  const group = NAV.find((g) => g.items.some((i) => i.page === page));

  return (
    <div className="flex min-h-full">
      <motion.aside
        animate={{ width: collapsed ? 68 : 252 }}
        transition={{ type: "spring", stiffness: 380, damping: 38 }}
        className="deck no-print sticky top-0 z-20 hidden h-screen shrink-0 lg:block"
      >
        <NavContent collapsed={collapsed} />
      </motion.aside>

      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 420, damping: 40 }}
              className="deck absolute inset-y-0 left-0 w-[268px] !bg-surface"
            >
              <button onClick={() => setDrawer(false)} className="absolute right-3 top-4 grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-surface-2" aria-label={t.common.close}>
                <X size={16} />
              </button>
              <NavContent collapsed={false} onNavigate={() => setDrawer(false)} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-bg px-3 sm:px-5">
          <button onClick={() => setDrawer(true)} className="grid size-9 place-items-center rounded-[8px] text-ink-2 hover:bg-surface-2 lg:hidden" aria-label={t.nav.menu}>
            <List size={20} />
          </button>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden size-9 place-items-center rounded-[8px] text-ink-3 hover:bg-surface-2 hover:text-ink-2 lg:grid"
            aria-label={collapsed ? t.nav.expand : t.nav.collapse}
            title={collapsed ? t.nav.expand : t.nav.collapse}
          >
            <SidebarSimple size={18} />
          </button>
          <div className="flex min-w-0 items-center gap-2 text-[13px]">
            {group && group.key !== "groupMain" && <span className="hidden truncate text-ink-4 sm:inline">{t.nav[group.key]}</span>}
            {group && group.key !== "groupMain" && <span className="hidden text-ink-4 sm:inline">/</span>}
            <span className="truncate font-medium text-ink">{t.nav[page]}</span>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <LangMenu />
            <ThemeMenu />
            <div className="mx-1 h-6 w-px bg-line" />
            <UserMenu />
          </div>
        </header>
        <main className="workspace-grid relative flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={page}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="print-full mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
