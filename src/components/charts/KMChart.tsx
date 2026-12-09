import { useMemo, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegendInteractive, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type KMSeries = {
  key: string;
  label: string;
  color: string;
  s: (number | null)[];
  lo?: (number | null)[];
  hi?: (number | null)[];
  until?: number | null;
  dash?: boolean;
  atRisk?: number[];
  width?: number;
};

export type TimeUnit = "months" | "years";

export function useTimeFormat(unit: TimeUnit) {
  const { num, t, int } = useI18n();
  return {
    tick: (d: number) => (unit === "years" ? int(Math.round(d / 365.25)) : int(Math.round(d / 30.4375))),
    label: (d: number) => (unit === "years" ? `${num(d / 365.25, 1)} ${t.common.years}` : `${int(Math.round(d / 30.4375))} ${t.common.months}`),
    axis: unit === "years" ? t.common.years : t.common.months,
  };
}

export function ticksFor(maxDays: number, unit: TimeUnit) {
  const step = unit === "years" ? (maxDays > 2200 ? 365.25 : 182.625) : maxDays > 2200 ? 365.25 : 182.625;
  const out: number[] = [];
  for (let d = 0; d <= maxDays + 1; d += step) out.push(Math.round(d));
  return out;
}

export function KMChart({
  grid,
  series,
  maxDays = 3652,
  unit = "years",
  showCI = false,
  height = 320,
  yDomain = [0, 1],
  yLabel,
  className,
  legend = true,
  median = true,
  valueFormat,
}: {
  grid: number[];
  series: KMSeries[];
  maxDays?: number;
  unit?: TimeUnit;
  showCI?: boolean;
  height?: number;
  yDomain?: [number, number];
  yLabel?: string;
  className?: string;
  legend?: boolean;
  median?: boolean;
  valueFormat?: (v: number) => string;
}) {
  const { num, f, t } = useI18n();
  const tf = useTimeFormat(unit);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const config = useMemo<ChartConfig>(() => Object.fromEntries(series.map((s) => [s.key, { label: s.label, color: s.color, dash: s.dash }])), [series]);

  const rows = useMemo(() => {
    const out: Record<string, number | [number, number] | null>[] = [];
    grid.forEach((tt, i) => {
      if (tt > maxDays + 1) return;
      const r: Record<string, number | [number, number] | null> = { t: tt };
      for (const s of series) {
        const beyond = s.until !== undefined && s.until !== null && tt > s.until;
        const v = s.s[i];
        r[s.key] = beyond || v === null || v === undefined ? null : v;
        if (showCI && s.lo && s.hi && !beyond && s.lo[i] !== null && s.hi[i] !== null) r[`${s.key}__band`] = [s.lo[i] as number, s.hi[i] as number];
      }
      out.push(r);
    });
    return out;
  }, [grid, series, maxDays, showCI]);

  const ticks = ticksFor(maxDays, unit);
  const fmt = valueFormat ?? ((v: number) => num(v, 3));

  return (
    <div className={cn("w-full", className)}>
      {legend && series.length > 1 && (
        <ChartContainer config={config} className="mb-2 aspect-auto h-auto">
          <ChartLegendInteractive
            keys={series.map((s) => s.key)}
            hidden={hidden}
            onToggle={(k) =>
              setHidden((h) => {
                const n = new Set(h);
                if (n.has(k)) n.delete(k);
                else n.add(k);
                return n;
              })
            }
          />
        </ChartContainer>
      )}
      <ChartContainer config={config} className="aspect-auto w-full" style={{ height }}>
        <ComposedChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="t"
            type="number"
            domain={[0, maxDays]}
            ticks={ticks}
            tickFormatter={tf.tick}
            tickLine={false}
            axisLine={{ stroke: "var(--axis)" }}
            label={{ value: tf.axis, position: "insideBottomRight", offset: -2, fontSize: 12 }}
            height={34}
          />
          <YAxis
            domain={yDomain}
            ticks={[yDomain[0], yDomain[0] + (yDomain[1] - yDomain[0]) * 0.25, yDomain[0] + (yDomain[1] - yDomain[0]) * 0.5, yDomain[0] + (yDomain[1] - yDomain[0]) * 0.75, yDomain[1]]}
            tickFormatter={(v) => num(v, 2)}
            tickLine={false}
            axisLine={false}
            width={42}
            label={yLabel ? { value: yLabel, angle: -90, position: "insideLeft", offset: 10, fontSize: 12 } : undefined}
          />
          {median && <ReferenceLine y={0.5} stroke="var(--axis)" strokeDasharray="3 3" />}
          <ChartTooltip
            cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
            content={
              <ChartTooltipContent indicator="line" sort labelFormatter={(_, p) => f(t.survival.tooltipAt, { t: tf.label(Number(p?.[0]?.payload?.t ?? 0)) })} valueFormatter={(v) => fmt(Number(v))} />
            }
          />
          {showCI &&
            series.map((s) =>
              hidden.has(s.key) || !s.lo ? null : (
                <Area
                  key={`${s.key}-band`}
                  dataKey={`${s.key}__band`}
                  type="stepAfter"
                  stroke="none"
                  fill={s.color}
                  fillOpacity={0.12}
                  isAnimationActive={false}
                  connectNulls={false}
                  activeDot={false}
                />
              ),
            )}
          {series.map((s) =>
            hidden.has(s.key) ? null : (
              <Line
                key={s.key}
                dataKey={s.key}
                name={s.label}
                type="stepAfter"
                stroke={s.color}
                strokeWidth={s.width ?? 2}
                strokeDasharray={s.dash ? "5 4" : undefined}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }}
                connectNulls={false}
                animationDuration={900}
                animationEasing="ease-out"
              />
            ),
          )}
        </ComposedChart>
      </ChartContainer>
    </div>
  );
}

/** Number-at-risk table aligned to yearly ticks. */
export function AtRiskTable({ series, ticks, unit = "years", maxDays = 3652 }: { series: KMSeries[]; ticks: number[]; unit?: TimeUnit; maxDays?: number }) {
  const { int, t } = useI18n();
  const tf = useTimeFormat(unit);
  const cols = ticks.map((d, i) => ({ d, i })).filter((c) => c.d <= maxDays + 2);
  const rows = series.filter((s) => s.atRisk);
  if (!rows.length) return null;
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead>
          <tr>
            <th className="pb-1 pr-3 text-left font-medium text-ink-4">{t.common.atRisk}</th>
            {cols.map((c) => (
              <th key={c.d} className="num pb-1 text-right font-medium text-ink-4">
                {tf.tick(c.d)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.key} className="border-t border-line">
              <td className="py-1 pr-3 text-ink-2">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="inline-block h-[3px] w-3 rounded-full" style={{ background: s.color }} />
                  {s.label}
                </span>
              </td>
              {cols.map((c) => (
                <td key={c.d} className="num py-1 text-right text-ink-3">
                  {int(s.atRisk![c.i])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
