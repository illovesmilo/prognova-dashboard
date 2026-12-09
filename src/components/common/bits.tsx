import { useEffect, useRef, type ReactNode } from "react";
import { animate, stagger } from "animejs";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/** Number that counts up with anime.js whenever `value` changes. */
export function CountUp({ value, format, duration = 900, className }: { value: number; format: (v: number) => string; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obj = { v: prev.current };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      el.textContent = format(value);
      prev.current = value;
      return;
    }
    const anim = animate(obj, {
      v: value,
      duration,
      ease: "outExpo",
      onUpdate: () => {
        el.textContent = format(obj.v);
      },
      onComplete: () => {
        el.textContent = format(value);
      },
    });
    prev.current = value;
    return () => {
      anim.pause();
    };
  }, [value, format, duration]);
  return (
    <span ref={ref} className={className}>
      {format(prev.current)}
    </span>
  );
}

/** Stagger-in children marked with [data-reveal] using anime.js. */
export function useReveal<T extends HTMLElement>(deps: unknown[] = []) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const targets = root.querySelectorAll<HTMLElement>("[data-reveal]");
    if (!targets.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    targets.forEach((t) => {
      t.style.opacity = "0";
    });
    const a = animate(targets, {
      opacity: [0, 1],
      translateY: [10, 0],
      duration: 620,
      delay: stagger(55),
      ease: "outCubic",
    });
    return () => {
      a.pause();
      targets.forEach((t) => {
        t.style.opacity = "";
        t.style.transform = "";
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

export function StatTile({
  label,
  value,
  sub,
  accent,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  /** @deprecated stat tiles no longer show icons */
  icon?: ReactNode;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div data-reveal className={cn("panel group relative overflow-hidden px-4 pb-3.5 pt-3.5", className)}>
      <div className="label-mono text-ink-3">{label}</div>
      <div className={cn("num mt-2 text-[26px] font-semibold leading-none", accent ? "text-accent" : "text-ink")}>{value}</div>
      {sub && <div className="mt-2 truncate text-[12px] text-ink-3">{sub}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <div className="label-mono mb-1.5 text-ink-3">{eyebrow}</div>
        )}
        <h1 className="text-[24px] font-semibold tracking-[-0.03em] text-ink sm:text-[27px]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-[14px] text-ink-3">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </motion.div>
  );
}

/** Footnote-style remark. `warn` gets a tinted box, `info` is a plain ruled note. */
export function Note({ children, tone = "info", className }: { children: ReactNode; tone?: "info" | "warn"; className?: string }) {
  return (
    <div
      className={cn(
        "border-l-2 py-1.5 pl-3 pr-2 text-[13px] leading-relaxed",
        tone === "warn" ? "rounded-r-lg border-warn bg-warn-soft text-ink-2" : "border-[var(--accent-line)] text-ink-3",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Legend({ items, className }: { items: { label: ReactNode; color: string; dash?: boolean }[]; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[12px] text-ink-2", className)}>
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          <span className={cn("inline-block w-3.5", it.dash ? "h-0 border-t-2 border-dashed" : "h-[3px] rounded-full")} style={it.dash ? { borderColor: it.color } : { background: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

export function KV({ k, v, className }: { k: ReactNode; v: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3 py-1.5 text-[13px]", className)}>
      <span className="text-ink-3">{k}</span>
      <span className="num text-right font-medium text-ink">{v}</span>
    </div>
  );
}

export function EmptyState({ icon, title, hint, action }: { icon: ReactNode; title: ReactNode; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid place-items-center px-6 py-14 text-center">
      <div className="grid size-12 place-items-center rounded-full bg-surface-2 text-ink-4">{icon}</div>
      <div className="mt-3 text-[14px] font-medium text-ink">{title}</div>
      {hint && <div className="mt-1 max-w-sm text-[13px] text-ink-3">{hint}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Brand mark: a Kaplan–Meier step curve on a flat cobalt tile. */
export function Logo({ size = 28, className }: { size?: number; className?: string; pulse?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#2f56f0" />
      <path d="M6.5 8.5h6v5h5v4h3.6v5h4" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
