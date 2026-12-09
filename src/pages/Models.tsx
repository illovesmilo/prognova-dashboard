import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ErrorBar, LabelList, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { useI18n } from "@/lib/i18n";
import { evaluation, type ModelKey } from "@/data/research";
import { evaluationData } from "@/data";
import { Badge, Card, CardBody, CardHeader, Table, Td, Th } from "@/components/ui/primitives";
import { ChartContainer, ChartLegendInteractive, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Note, PageHeader, useReveal } from "@/components/common/bits";
import { MODEL_COLOR, cn } from "@/lib/utils";

const MODELS: ModelKey[] = ["cox", "sst", "deepsurv"];
type Row = { key: ModelKey | "km"; c: number | null; lo: number | null; hi: number | null; ibs: number; auc: number | null };

/** Research question 2: statistical vs machine-learning models, compared on C-index and IBS. */
export default function Models() {
  const { t, num, lang } = useI18n();
  const reveal = useReveal<HTMLDivElement>([lang]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const modelConfig: ChartConfig = {
    cox: { label: t.modelNames.cox, color: MODEL_COLOR.cox },
    sst: { label: t.modelNames.sst, color: MODEL_COLOR.sst },
    deepsurv: { label: t.modelNames.deepsurv, color: MODEL_COLOR.deepsurv },
    km: { label: t.modelNames.km, color: MODEL_COLOR.km, dash: true },
  };

  const rows: Row[] = [
    ...MODELS.map((m) => {
      const c = evaluation.cindex.find((x) => x.model === m)!;
      return { key: m, c: c.c, lo: c.lo, hi: c.hi, ibs: evaluation.ibs[m], auc: evaluation.auc[m].mean };
    }),
    { key: "km", c: null, lo: null, hi: null, ibs: evaluation.ibs.km, auc: null },
  ];
  const bestC = Math.max(...rows.map((r) => r.c ?? 0));
  const bestIbs = Math.min(...rows.map((r) => r.ibs));
  const bestAuc = Math.max(...rows.map((r) => r.auc ?? 0));

  const cRows = evaluation.cindex.map((c) => ({ model: c.model, name: c.model === "sst" ? "SST" : t.modelNames[c.model], c: c.c, err: [c.c - c.lo, c.hi - c.c], lo: c.lo, hi: c.hi }));
  const brierRows = useMemo(
    () =>
      evaluationData.evalTimes.map((tt, i) => ({
        t: tt,
        cox: evaluationData.brier.cox[i],
        sst: evaluationData.brier.sst[i],
        deepsurv: evaluationData.brier.deepsurv[i],
        km: evaluationData.brier.km[i],
      })),
    [],
  );
  const toggle = (k: string) =>
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const best = (on: boolean, text: string) => (
    <span className={cn("inline-flex items-center gap-1.5", on && "font-semibold text-ink")}>
      {text}
      {on && <Badge tone="accent">{t.models.best}</Badge>}
    </span>
  );

  return (
    <div ref={reveal}>
      <PageHeader title={t.nav.models} subtitle={t.models.subtitle} />

      <Card data-reveal>
        <CardHeader title={t.models.tableTitle} />
        <CardBody className="pt-3">
          <Table>
            <thead>
              <tr>
                <Th>{t.common.model}</Th>
                <Th align="right">
                  {t.models.cindex} ({t.common.ci95})
                </Th>
                <Th align="right">{t.models.ibs}</Th>
                <Th align="right">{t.models.aucMean}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <Td>
                    <span className="inline-flex items-center gap-2.5">
                      <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: MODEL_COLOR[r.key] }} />
                      <span>
                        <span className="block font-medium text-ink">{t.modelNames[r.key].split(" (")[0]}</span>
                        <span className="block text-[12px] text-ink-3">{t.models.kind[r.key]}</span>
                      </span>
                    </span>
                  </Td>
                  <Td align="right" mono>
                    {r.c === null ? num(0.5, 1) : best(r.c === bestC, `${num(r.c, 3)} (${num(r.lo!, 3)}–${num(r.hi!, 3)})`)}
                  </Td>
                  <Td align="right" mono>
                    {best(r.ibs === bestIbs, num(r.ibs, 3))}
                  </Td>
                  <Td align="right" mono>
                    {r.auc === null ? "–" : best(r.auc === bestAuc, num(r.auc, 3))}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="mt-3 text-[12px] text-ink-3">
            {t.models.cindex}: {t.common.higher}. {t.models.ibs}: {t.common.lower}.
          </p>
        </CardBody>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <Card data-reveal className="xl:col-span-5">
          <CardHeader title={t.models.cTitle} desc={t.models.cDesc} />
          <CardBody>
            <ChartContainer config={modelConfig} className="aspect-auto h-[300px] w-full">
              <BarChart data={cRows} margin={{ top: 24, right: 64, left: 0 }} barCategoryGap="34%">
                <CartesianGrid vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: "var(--axis)" }} tick={{ fontSize: 12.5 }} />
                <YAxis domain={[0.5, 0.85]} ticks={[0.5, 0.6, 0.7, 0.8]} tickLine={false} axisLine={false} tickFormatter={(v) => num(v, 2)} width={38} />
                <ReferenceLine
                  y={0.7}
                  stroke="var(--ink-4)"
                  strokeDasharray="5 4"
                  label={{ value: `${t.models.target} ${num(0.7, 2)}`, position: "right", fontSize: 12, fill: "var(--ink-3)" }}
                />
                <ChartTooltip
                  cursor={{ fill: "var(--surface-2)" }}
                  content={
                    <ChartTooltipContent
                      hideIndicator
                      valueFormatter={(v, _, it) => `${num(Number(v), 4)} (${num((it.payload as { lo: number }).lo, 4)}–${num((it.payload as { hi: number }).hi, 4)})`}
                    />
                  }
                />
                <Bar dataKey="c" radius={[4, 4, 0, 0]} maxBarSize={48}>
                  {cRows.map((r) => (
                    <Cell key={r.model} fill={r.model === "cox" ? "var(--accent)" : "var(--chart-muted)"} />
                  ))}
                  <ErrorBar dataKey="err" width={8} strokeWidth={1.5} stroke="var(--ink-2)" />
                  <LabelList
                    dataKey="c"
                    position="top"
                    offset={18}
                    formatter={(v: number) => num(v, 3)}
                    style={{ fontSize: 12, fontWeight: 600, fill: "var(--ink)" }}
                  />
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardBody>
        </Card>

        <Card data-reveal className="xl:col-span-7">
          <CardHeader title={t.models.brierTitle} desc={t.models.brierDesc} />
          <CardBody>
            <ChartContainer config={modelConfig} className="mb-2 aspect-auto h-auto">
              <ChartLegendInteractive keys={["cox", "sst", "deepsurv", "km"]} hidden={hidden} onToggle={toggle} />
            </ChartContainer>
            <ChartContainer config={modelConfig} className="aspect-auto h-[270px] w-full">
              <LineChart data={brierRows} margin={{ top: 8, right: 16, left: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="t"
                  type="number"
                  domain={[0, 1826]}
                  ticks={[0, 365, 730, 1096, 1461, 1826]}
                  tickFormatter={(d) => num(d / 365.25, 0)}
                  tickLine={false}
                  label={{ value: t.common.years, position: "insideBottomRight", offset: -2, fontSize: 12 }}
                  height={32}
                />
                <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={(v) => num(v, 2)} domain={[0, "auto"]} />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      indicator="line"
                      sort={false}
                      labelFormatter={(_, p) => `${num(Number(p?.[0]?.payload?.t ?? 0) / 365.25, 2)} ${t.common.years}`}
                      valueFormatter={(v) => num(Number(v), 4)}
                    />
                  }
                />
                {(["cox", "sst", "deepsurv", "km"] as const).map((k) =>
                  hidden.has(k) ? null : (
                    <Line
                      key={k}
                      dataKey={k}
                      type="monotone"
                      stroke={MODEL_COLOR[k]}
                      strokeWidth={2}
                      strokeDasharray={k === "km" ? "5 4" : undefined}
                      dot={false}
                      activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }}
                    />
                  ),
                )}
              </LineChart>
            </ChartContainer>
          </CardBody>
        </Card>
      </div>

      <Note className="mt-4">{t.models.conclusion}</Note>
    </div>
  );
}
