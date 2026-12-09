import { useState } from "react";
import { motion } from "motion/react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Legend } from "@/components/common/bits";

export type ForestRow = { key: string; label: string; hr: number; lo: number; hi: number; p: number };

/** Forest plot on a log axis. Significant rows use series colour, the rest are muted. */
export function ForestPlot({ rows, min = 0.25, max = 8, showP = true }: { rows: ForestRow[]; min?: number; max?: number; showP?: boolean }) {
  const { num, pval, t } = useI18n();
  const [hover, setHover] = useState<string | null>(null);
  const lmin = Math.log(min);
  const lmax = Math.log(max);
  const pos = (v: number) => ((Math.log(Math.min(max, Math.max(min, v))) - lmin) / (lmax - lmin)) * 100;
  const ticks = [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64].filter((v) => v >= min && v <= max);
  const one = pos(1);
  return (
    <div>
      <div className="grid grid-cols-[minmax(110px,170px)_1fr_auto] items-center gap-x-3 sm:grid-cols-[minmax(140px,200px)_1fr_150px_64px]">
        <div />
        <div className="relative h-5">
          {ticks.map((v) => (
            <span key={v} className="num absolute -translate-x-1/2 text-[12px] text-ink-4" style={{ left: `${pos(v)}%` }}>
              {v < 1 ? num(v, 2) : v}
            </span>
          ))}
        </div>
        <div className="hidden text-right text-[12px] font-medium text-ink-4 sm:block">
          {t.common.hr} ({t.common.ci95})
        </div>
        {showP && <div className="hidden text-right text-[12px] font-medium text-ink-4 sm:block">p</div>}
        {rows.map((r, i) => {
          const sig = r.p < 0.05;
          const color = sig ? "var(--chart-1)" : "var(--chart-muted)";
          const clippedLo = r.lo < min;
          const clippedHi = r.hi > max;
          return (
            <div key={r.key} className="contents" onMouseEnter={() => setHover(r.key)} onMouseLeave={() => setHover(null)}>
              <div className={cn("truncate py-1.5 text-[13px]", sig ? "font-medium text-ink" : "text-ink-3")} title={r.label}>
                {r.label}
              </div>
              <div className={cn("relative h-8 rounded-md transition-colors", hover === r.key && "bg-surface-2")}>
                <div className="absolute inset-y-0 w-px bg-line-strong" style={{ left: `${one}%` }} />
                <motion.div
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.7, delay: i * 0.04, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute top-1/2 h-[2px] -translate-y-1/2 rounded-full"
                  style={{
                    left: `${pos(r.lo)}%`,
                    width: `${pos(r.hi) - pos(r.lo)}%`,
                    background: color,
                    transformOrigin: `${((one - pos(r.lo)) / Math.max(0.0001, pos(r.hi) - pos(r.lo))) * 100}% 50%`,
                  }}
                />
                {clippedLo && (
                  <span className="absolute top-1/2 -translate-y-1/2 text-[12px]" style={{ left: 0, color }}>
                    ◂
                  </span>
                )}
                {clippedHi && (
                  <span className="absolute top-1/2 -translate-y-1/2 text-[12px]" style={{ right: 0, color }}>
                    ▸
                  </span>
                )}
                <motion.div
                  initial={{ scale: 0, opacity: 0 }}
                  whileInView={{ scale: 1, opacity: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.35 + i * 0.04, type: "spring", stiffness: 500, damping: 25 }}
                  className="absolute top-1/2 size-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface"
                  style={{ left: `${pos(r.hr)}%`, background: color }}
                />
              </div>
              <div className="num col-span-1 text-right text-[12px] text-ink-2 sm:col-span-1">
                <span className={cn(sig ? "font-semibold text-ink" : "")}>{num(r.hr, 2)}</span>
                <span className="hidden text-ink-4 sm:inline">
                  {" "}
                  ({num(r.lo, 2)}–{num(r.hi, 2)})
                </span>
              </div>
              {showP && <div className={cn("num hidden text-right text-[12px] sm:block", sig ? "text-ink" : "text-ink-4")}>{pval(r.p)}</div>}
            </div>
          );
        })}
      </div>
      <Legend
        className="mt-3"
        items={[
          { label: `${t.common.significant} (p < 0,05)`.replace("0,05", num(0.05, 2)), color: "var(--chart-1)" },
          { label: t.common.notSignificant, color: "var(--chart-muted)" },
        ]}
      />
    </div>
  );
}
