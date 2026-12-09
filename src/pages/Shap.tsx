import { useState } from "react";
import { motion } from "motion/react";
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
import { useI18n } from "@/lib/i18n";
import { shapResults } from "@/data/research";
import { Badge, Card, CardBody, CardHeader, Segmented, Table, Td, Th } from "@/components/ui/primitives";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { PageHeader, useReveal } from "@/components/common/bits";
import { MODEL_COLOR } from "@/lib/utils";

type ML = "sst" | "deepsurv";
type VType = "cancer" | "stage" | "age" | "sex" | "race";
const VCOLOR: Record<VType, string> = { cancer: "#c9645f", stage: "#6382d6", age: "#4fa27f", sex: "#8a72bd", race: "#c4994d" };
const vtype = (k: string): VType => (k === "age" ? "age" : k.startsWith("stage") ? "stage" : k.startsWith("sex") ? "sex" : k.startsWith("race") ? "race" : "cancer");
const VLABEL: Record<string, Record<VType, string>> = {
  id: { cancer: "Cancer type", stage: "Stage", age: "Age", sex: "Sex", race: "Race" },
  en: { cancer: "Cancer type", stage: "Stage", age: "Age", sex: "Sex", race: "Race" },
  zh: { cancer: "癌症类型", stage: "分期", age: "年龄", sex: "性别", race: "种族" },
};
const RANKTYPE: Record<string, VType> = { cancer_type: "cancer", tumor_stage_group: "stage", stage: "stage", age: "age", sex: "sex", race: "race" };

/** Research question 3: which variables drive individual risk, and do the models agree. */
export default function Shap() {
  const { t, num, cancer, lang } = useI18n();
  const reveal = useReveal<HTMLDivElement>([lang]);
  const [model, setModel] = useState<ML>("sst");

  const featLabel = (k: string) => t.covariates[k] ?? k;
  const featTip = (k: string) => (/^[A-Z]{2,5}$/.test(k) ? `${k} · ${cancer(k)}` : featLabel(k));
  const key = model === "sst" ? "sst" : "ds";
  const cfg: ChartConfig = { v: { label: t.modelNames[model], color: MODEL_COLOR[model] } };
  const top = [...shapResults.top15].map((r) => ({ f: r.f, name: featLabel(r.f), v: r[key] })).sort((a, b) => b.v - a.v);

  const measures = ["cox", "sst", "ds", "psst", "pds"] as const;

  return (
    <div ref={reveal}>
      <PageHeader title={t.shap.title} subtitle={t.shap.subtitle} />

      <div className="grid gap-4 xl:grid-cols-12">
        <Card data-reveal className="xl:col-span-7">
          <CardHeader
            title={t.shap.globalTitle}
            desc={t.shap.globalDesc}
            actions={
              <Segmented<ML>
                size="sm"
                value={model}
                onChange={setModel}
                options={[
                  { value: "sst", label: "SST" },
                  { value: "deepsurv", label: t.modelNames.deepsurv },
                ]}
              />
            }
          />
          <CardBody>
            <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-ink-2">
              {(Object.keys(VCOLOR) as VType[]).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-2.5 rounded-[4px]" style={{ background: VCOLOR[k] }} />
                  {(VLABEL[lang] ?? VLABEL.id)[k]}
                </span>
              ))}
            </div>
            <ChartContainer config={cfg} className="aspect-auto h-[440px] w-full">
              <BarChart data={top} layout="vertical" margin={{ left: 4, right: 40 }} barCategoryGap={6}>
                <CartesianGrid horizontal={false} />
                <XAxis type="number" tickLine={false} axisLine={false} tickFormatter={(v) => num(v, 2)} />
                <YAxis type="category" dataKey="name" width={150} tickLine={false} axisLine={false} tick={{ fontSize: 12.5 }} />
                <ChartTooltip
                  cursor={{ fill: "var(--surface-2)" }}
                  content={<ChartTooltipContent hideIndicator labelFormatter={(_, p) => featTip(String((p?.[0]?.payload as { f: string })?.f ?? ""))} valueFormatter={(v) => num(Number(v), 4)} />}
                />
                <Bar dataKey="v" fill="var(--color-v)" radius={[0, 4, 4, 0]} maxBarSize={16} animationDuration={600}>
                  {top.map((r) => (
                    <Cell key={r.f} fill={VCOLOR[vtype(r.f)]} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardBody>
        </Card>

        <div className="grid content-start gap-4 xl:col-span-5">
          <Card data-reveal>
            <CardHeader title={t.shap.agreeTitle} desc={t.shap.agreeDesc} />
            <CardBody className="pt-2">
              <Table>
                <thead>
                  <tr>
                    <Th>{t.common.variable}</Th>
                    {measures.map((m) => (
                      <Th key={m} align="center" className="!normal-case !tracking-normal">
                        <span className="block max-w-[64px] whitespace-normal text-[12px] leading-tight">{t.shap.measures[m]}</span>
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shapResults.ranks.map((r, ri) => (
                    <tr key={r.v}>
                      <Td className="font-medium text-ink">
                        <span className="inline-flex items-center gap-2">
                          <span className="inline-block size-2.5 shrink-0 rounded-[4px]" style={{ background: VCOLOR[RANKTYPE[r.v] ?? "cancer"] }} />
                          {t.vars[r.v]}
                        </span>
                      </Td>
                      {measures.map((m) => (
                        <Td key={m} align="center">
                          <motion.span
                            initial={{ scale: 0.6, opacity: 0 }}
                            whileInView={{ scale: 1, opacity: 1 }}
                            viewport={{ once: true }}
                            transition={{ delay: ri * 0.05 }}
                            className="num inline-grid size-7 place-items-center rounded-lg text-[12px] font-semibold"
                            style={{
                              background: `color-mix(in oklab, var(--accent) ${Math.round((6 - r[m]) * 17)}%, var(--surface-2))`,
                              color: r[m] <= 2 ? "#fff" : "var(--ink-2)",
                            }}
                          >
                            {r[m]}
                          </motion.span>
                        </Td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </Table>
              <div className="num mt-3 flex flex-wrap gap-2 text-[12px]">
                <Badge tone="accent">ρ Cox–DeepSurv {num(shapResults.spearman.coxVsDs, 2)}</Badge>
                <Badge tone="accent">ρ SST–DeepSurv {num(shapResults.spearman.sstVsDs, 2)}</Badge>
              </div>
            </CardBody>
          </Card>
          <Card data-reveal>
            <CardHeader title={t.shap.readTitle} />
            <CardBody className="space-y-2 pt-3 text-[13px] leading-relaxed text-ink-2">
              <p>{t.shap.read1}</p>
              <p>{t.shap.read2}</p>
              <p>{t.shap.read3}</p>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
