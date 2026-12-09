import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { CaretDown, Check, MagnifyingGlass, X } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------- Button
type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "soft";
type BtnSize = "sm" | "md" | "lg" | "icon" | "icon-sm";
const btnBase =
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[8px] font-medium transition-[background,color,border-color,box-shadow,opacity] duration-150 disabled:opacity-50 disabled:pointer-events-none";
const btnVariants: Record<BtnVariant, string> = {
  primary: "brand-btn",
  secondary: "border border-line bg-surface text-ink shadow-[var(--shadow-sm)] hover:border-line-strong hover:bg-surface-2",
  ghost: "text-ink-2 hover:bg-surface-2 hover:text-ink",
  danger: "border border-line bg-surface text-critical hover:bg-critical-soft hover:border-critical/30",
  soft: "bg-accent-soft text-accent ring-1 ring-inset ring-[var(--accent-line)] hover:brightness-95 dark:hover:brightness-125",
};
const btnSizes: Record<BtnSize, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-9 px-3.5 text-[14px]",
  lg: "h-11 px-5 text-[14.5px]",
  icon: "size-9",
  "icon-sm": "size-8",
};

export const Button = React.forwardRef<HTMLButtonElement, Omit<React.ComponentProps<typeof motion.button>, "ref"> & { variant?: BtnVariant; size?: BtnSize }>(
  ({ className, variant = "secondary", size = "md", ...props }, ref) => (
    <motion.button
      ref={ref}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 600, damping: 30 }}
      className={cn(btnBase, btnVariants[variant], btnSizes[size], className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";

// ---------------------------------------------------------------- Card
export function Card({ className, children, ...rest }: React.ComponentProps<"section">) {
  return (
    <section className={cn("panel", className)} {...rest}>
      {children}
    </section>
  );
}

export function CardHeader({
  title,
  desc,
  actions,
  className,
}: {
  title: React.ReactNode;
  desc?: React.ReactNode;
  /** @deprecated card headers no longer show icons */
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-start justify-between gap-3 px-5 pt-4", className)}>
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>
        {desc && <p className="mt-0.5 text-[13px] leading-snug text-ink-3">{desc}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function CardBody({ className, ...rest }: React.ComponentProps<"div">) {
  return <div className={cn("px-5 pb-5 pt-4", className)} {...rest} />;
}

// ---------------------------------------------------------------- Badge
type Tone = "neutral" | "accent" | "good" | "warn" | "serious" | "critical";
const tones: Record<Tone, string> = {
  neutral: "bg-surface-3 text-ink-2",
  accent: "bg-accent-soft text-accent",
  good: "bg-good-soft text-good",
  warn: "bg-warn-soft text-warn",
  serious: "bg-serious-soft text-serious",
  critical: "bg-critical-soft text-critical",
};
export function Badge({ tone = "neutral", className, children, icon }: { tone?: Tone; className?: string; children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-medium leading-4", tones[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

// ---------------------------------------------------------------- Form controls
export const inputCls =
  "h-9 w-full rounded-[8px] border border-line bg-surface px-3 text-[14px] text-ink placeholder:text-ink-4 transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-4 focus:ring-[var(--focus)]";

export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(({ className, ...p }, ref) => <input ref={ref} className={cn(inputCls, className)} {...p} />);
Input.displayName = "Input";

export function Textarea({ className, ...p }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(inputCls, "h-auto min-h-[72px] py-2", className)} {...p} />;
}

export function Select({
  value,
  onChange,
  options,
  className,
  id,
  disabled,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  className?: string;
  id?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <select id={id} aria-label={ariaLabel} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} className={cn(inputCls, "appearance-none pr-8")}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <CaretDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-3" />
    </div>
  );
}

export function Field({ label, hint, children, htmlFor, className }: { label: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode; htmlFor?: string; className?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink-2">
        {label}
      </label>
      {children}
      {hint && <p className="text-[12px] text-ink-3">{hint}</p>}
    </div>
  );
}

export function Switch({ checked, onChange, label, id }: { checked: boolean; onChange: (v: boolean) => void; label?: React.ReactNode; id?: string }) {
  return (
    <label htmlFor={id} className="inline-flex cursor-pointer select-none items-center gap-2 text-[13px] text-ink-2">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn("relative h-5 w-9 rounded-full border transition-colors", checked ? "brand-fill border-transparent" : "border-line-strong bg-surface-3")}
      >
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 700, damping: 35 }}
          className={cn("absolute top-[2px] size-3.5 rounded-full shadow-sm", checked ? "right-[2px] bg-white" : "left-[2px] bg-surface")}
        />
      </button>
      {label}
    </label>
  );
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[13px] text-ink-2">
      <span className={cn("grid size-4 place-items-center rounded-[4px] border transition", checked ? "brand-fill border-transparent text-white" : "border-line-strong bg-surface")}>
        {checked && <Check size={11} weight="bold" />}
      </span>
      <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

// ---------------------------------------------------------------- Segmented control with sliding indicator
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = "md",
  className,
  layoutId,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode; icon?: React.ReactNode }[];
  size?: "sm" | "md";
  className?: string;
  layoutId?: string;
}) {
  const lid = React.useId();
  return (
    <div role="radiogroup" className={cn("inline-flex rounded-[8px] border border-line bg-surface-2 p-0.5", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] font-medium transition-colors",
              size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-8 px-3 text-[13px]",
              active ? "text-ink" : "text-ink-3 hover:text-ink-2",
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId ?? `seg-${lid}`}
                className="absolute inset-0 rounded-[7px] border border-line bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-surface-3"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative inline-flex items-center gap-1.5">
              {o.icon}
              {o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- Tabs (underline)
export function Tabs<T extends string>({
  value,
  onChange,
  items,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: React.ReactNode; icon?: React.ReactNode; count?: number }[];
  className?: string;
}) {
  const lid = React.useId();
  return (
    <div role="tablist" className={cn("flex gap-1 overflow-x-auto border-b border-line", className)}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(it.value)}
            className={cn("relative inline-flex h-10 items-center gap-2 whitespace-nowrap px-3 text-[14px] font-medium transition-colors", active ? "text-ink" : "text-ink-3 hover:text-ink-2")}
          >
            {it.icon}
            {it.label}
            {it.count !== undefined && <span className="num rounded bg-surface-3 px-1.5 text-[12px] text-ink-3">{it.count}</span>}
            {active && <motion.span layoutId={`tab-${lid}`} className="brand-fill absolute inset-x-2 -bottom-px h-[2px] rounded-full" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- Dialog
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  width = 480,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
}) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[rgba(5,9,20,0.5)] backdrop-blur-[3px]" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className="panel relative w-full overflow-hidden !shadow-pop"
            style={{ maxWidth: width }}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h3 className="text-[15px] font-semibold">{title}</h3>
              <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="close">
                <X size={16} />
              </Button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
            {footer && <div className="flex justify-end gap-2 border-t border-line bg-surface-2 px-5 py-3">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------- Combobox with search + keyboard navigation
export function Combobox({
  value,
  onChange,
  options,
  placeholder,
  renderOption,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; hint?: string; meta?: string }[];
  placeholder?: string;
  renderOption?: (o: { value: string; label: string; hint?: string; meta?: string }) => React.ReactNode;
  id?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [hi, setHi] = React.useState(0);
  const ref = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);
  const current = options.find((o) => o.value === value);
  const filtered = React.useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    return options.filter((o) => `${o.value} ${o.label} ${o.hint ?? ""}`.toLowerCase().includes(s));
  }, [q, options]);
  React.useEffect(() => {
    if (!open) return;
    const on = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", on);
    return () => document.removeEventListener("mousedown", on);
  }, [open]);
  React.useEffect(() => setHi(0), [q]);
  React.useEffect(() => {
    listRef.current?.querySelector(`[data-i="${hi}"]`)?.scrollIntoView({ block: "nearest" });
  }, [hi]);
  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
    setQ("");
  };
  return (
    <div ref={ref} className="relative">
      <button id={id} type="button" onClick={() => setOpen((o) => !o)} className={cn(inputCls, "flex items-center justify-between gap-2 text-left")} aria-haspopup="listbox" aria-expanded={open}>
        <span className="flex min-w-0 items-center gap-2">
          {current ? (
            <>
              <span className="num rounded bg-surface-3 px-1.5 text-[12px] font-semibold text-ink-2">{current.value}</span>
              <span className="truncate">{current.label}</span>
            </>
          ) : (
            <span className="text-ink-4">{placeholder}</span>
          )}
        </span>
        <CaretDown size={14} className={cn("shrink-0 text-ink-3 transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
            className="mt-1.5 w-full overflow-hidden rounded-[8px] border border-line bg-surface"
          >
            <div className="flex items-center gap-2 border-b border-line px-3 focus-within:bg-surface-2">
              <MagnifyingGlass size={15} className="text-ink-3" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={placeholder}
                className="h-10 w-full bg-transparent text-[14px] outline-none placeholder:text-ink-4" style={{ outline: "none" }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setHi((h) => Math.min(filtered.length - 1, h + 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setHi((h) => Math.max(0, h - 1));
                  } else if (e.key === "Enter" && filtered[hi]) {
                    e.preventDefault();
                    pick(filtered[hi].value);
                  } else if (e.key === "Escape") setOpen(false);
                }}
              />
            </div>
            <ul ref={listRef} role="listbox" className="max-h-60 overflow-y-auto p-1">
              {filtered.map((o, i) => (
                <li
                  key={o.value}
                  data-i={i}
                  role="option"
                  aria-selected={o.value === value}
                  onMouseEnter={() => setHi(i)}
                  onClick={() => pick(o.value)}
                  className={cn("flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px]", i === hi && "bg-surface-2")}
                >
                  {renderOption ? (
                    renderOption(o)
                  ) : (
                    <>
                      <span className="num w-11 shrink-0 text-[12px] font-semibold text-ink-3">{o.value}</span>
                      <span className="flex-1 truncate text-ink">{o.label}</span>
                      {o.meta && <span className="num text-[12px] text-ink-4">{o.meta}</span>}
                    </>
                  )}
                  {o.value === value && <Check size={14} className="text-accent" weight="bold" />}
                </li>
              ))}
              {!filtered.length && <li className="px-2 py-6 text-center text-[13px] text-ink-3">—</li>}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------- Table helpers
export function Table({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full border-collapse text-[13px]">{children}</table>
    </div>
  );
}
export function Th({ children, className, align = "left" }: { children?: React.ReactNode; className?: string; align?: "left" | "right" | "center" }) {
  return (
    <th
      className={cn(
        "label-mono whitespace-nowrap border-b border-line bg-surface-2 px-3 py-2 !font-medium text-ink-3 first:rounded-tl-lg last:rounded-tr-lg",
        align === "right" && "text-right",
        align === "center" && "text-center",
        className,
      )}
    >
      {children}
    </th>
  );
}
export function Td({ children, className, align = "left", mono }: { children?: React.ReactNode; className?: string; align?: "left" | "right" | "center"; mono?: boolean }) {
  return <td className={cn("border-b border-line px-3 py-2 align-middle text-ink-2", align === "right" && "text-right", align === "center" && "text-center", mono && "num whitespace-nowrap", className)}>{children}</td>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-surface-3", className)} />;
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="num rounded border border-line bg-surface-2 px-1 text-[12px] text-ink-3">{children}</kbd>;
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-line", className)} />;
}
