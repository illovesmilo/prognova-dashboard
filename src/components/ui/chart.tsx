// shadcn/ui chart primitives (https://ui.shadcn.com/charts), adapted to this project's tokens.
import * as React from "react";
import * as RechartsPrimitive from "recharts";
import { cn } from "@/lib/utils";

export type ChartConfig = {
  [k in string]: {
    label?: React.ReactNode;
    icon?: React.ComponentType;
    color?: string;
    dash?: boolean;
  };
};

type ChartContextProps = { config: ChartConfig };
const ChartContext = React.createContext<ChartContextProps | null>(null);

export function useChart() {
  const context = React.useContext(ChartContext);
  if (!context) throw new Error("useChart must be used within a <ChartContainer />");
  return context;
}

export const ChartContainer = React.forwardRef<
  HTMLDivElement,
  React.ComponentProps<"div"> & {
    config: ChartConfig;
    children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"];
  }
>(({ id, className, children, config, ...props }, ref) => {
  const uniqueId = React.useId();
  const chartId = `chart-${id || uniqueId.replace(/:/g, "")}`;
  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-chart={chartId}
        ref={ref}
        className={cn(
          "flex aspect-video justify-center text-xs [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-none [&_.recharts-sector]:outline-none [&_.recharts-surface]:outline-none",
          className,
        )}
        {...props}
      >
        <ChartStyle id={chartId} config={config} />
        <RechartsPrimitive.ResponsiveContainer>{children}</RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
});
ChartContainer.displayName = "Chart";

const ChartStyle = ({ id, config }: { id: string; config: ChartConfig }) => {
  const colorConfig = Object.entries(config).filter(([, c]) => c.color);
  if (!colorConfig.length) return null;
  return (
    <style
      dangerouslySetInnerHTML={{
        __html: `[data-chart=${id}] {\n${colorConfig.map(([key, c]) => `  --color-${key.replace(/[^a-zA-Z0-9_-]/g, "_")}: ${c.color};`).join("\n")}\n}`,
      }}
    />
  );
};

export const ChartTooltip = RechartsPrimitive.Tooltip;

type TooltipItem = {
  name?: string | number;
  value?: number | string | Array<number | string>;
  dataKey?: string | number;
  color?: string;
  payload?: Record<string, unknown>;
  fill?: string;
  stroke?: string;
};

export const ChartTooltipContent = React.forwardRef<
  HTMLDivElement,
  {
    active?: boolean;
    payload?: TooltipItem[];
    label?: React.ReactNode;
    className?: string;
    hideLabel?: boolean;
    hideIndicator?: boolean;
    indicator?: "line" | "dot" | "dashed";
    nameKey?: string;
    labelFormatter?: (label: React.ReactNode, payload: TooltipItem[]) => React.ReactNode;
    valueFormatter?: (value: number | string, name: string, item: TooltipItem) => React.ReactNode;
    sort?: boolean;
    footer?: React.ReactNode;
  }
>(({ active, payload, className, indicator = "dot", hideLabel = false, hideIndicator = false, label, labelFormatter, valueFormatter, nameKey, sort, footer }, ref) => {
  const { config } = useChart();
  if (!active || !payload?.length) return null;
  const items = payload.filter((p) => p.value !== undefined && p.value !== null && !(typeof p.dataKey === "string" && p.dataKey.endsWith("__band")));
  const sorted = sort ? [...items].sort((a, b) => Number(b.value) - Number(a.value)) : items;
  return (
    <div ref={ref} className={cn("grid min-w-[10rem] max-w-[18rem] items-start gap-1.5 rounded-lg border border-line bg-surface/95 px-3 py-2 text-xs shadow-pop backdrop-blur", className)}>
      {!hideLabel && <div className="font-medium text-ink">{labelFormatter ? labelFormatter(label, items) : label}</div>}
      <div className="grid gap-1">
        {sorted.map((item, index) => {
          const key = `${nameKey ? item.payload?.[nameKey] : item.dataKey || item.name || "value"}`;
          const itemConfig = config[key];
          const color = itemConfig?.color || item.color || item.stroke || item.fill;
          return (
            <div key={`${key}-${index}`} className="flex w-full items-center gap-2">
              {!hideIndicator && (
                <span
                  className={cn("shrink-0", indicator === "dot" ? "size-2 rounded-full" : indicator === "line" ? "h-0.5 w-3 rounded" : "h-0 w-3 border-t-2 border-dashed")}
                  style={indicator === "dashed" ? { borderColor: color } : { background: color }}
                />
              )}
              <span className="flex-1 truncate text-ink-3">{itemConfig?.label ?? item.name}</span>
              <span className="num font-medium text-ink">{valueFormatter ? valueFormatter(item.value as number, String(item.name), item) : String(item.value)}</span>
            </div>
          );
        })}
      </div>
      {footer}
    </div>
  );
});
ChartTooltipContent.displayName = "ChartTooltip";

export const ChartLegend = RechartsPrimitive.Legend;

/** Interactive legend: each key can be toggled; hidden keys are greyed out. */
export function ChartLegendInteractive({ keys, hidden, onToggle, className }: { keys: string[]; hidden?: Set<string>; onToggle?: (k: string) => void; className?: string }) {
  const { config } = useChart();
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5", className)}>
      {keys.map((k) => {
        const c = config[k];
        const off = hidden?.has(k);
        return (
          <button
            key={k}
            type="button"
            onClick={() => onToggle?.(k)}
            className={cn("group inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-xs text-ink-2 transition hover:bg-surface-2", off && "opacity-40", !onToggle && "cursor-default")}
            aria-pressed={!off}
          >
            <span className={cn("inline-block w-3.5 rounded-full", c?.dash ? "h-0 border-t-2 border-dashed" : "h-[3px]")} style={c?.dash ? { borderColor: c?.color } : { background: c?.color }} />
            <span>{c?.label ?? k}</span>
          </button>
        );
      })}
    </div>
  );
}
