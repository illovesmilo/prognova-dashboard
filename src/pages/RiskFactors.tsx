import { useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { km, STAGES, RACES } from "@/data";
import { coxA, coxAFit, coxBFit } from "@/data/research";
import { Card, CardBody, CardHeader, Segmented, Table, Td, Th } from "@/components/ui/primitives";
import { KV, Note, PageHeader, useReveal } from "@/components/common/bits";
import { ForestPlot } from "@/components/charts/ForestPlot";
import { AtRiskTable, KMChart, type KMSeries } from "@/components/charts/KMChart";
import { SERIES } from "@/lib/utils";

type GroupKey = "tumor_stage_group" | "sex" | "age_group" | "race";
const ORDER: Record<GroupKey, string[]> = {
  tumor_stage_group: STAGES.filter((s) => s !== "Stage 0"),
  sex: ["Female", "Male"],
  age_group: ["Under 40", "40 to 59", "60 to 74", "75 and above"],
  race: RACES.filter((r) => !r.startsWith("American Indian") && !r.startsWith("Native Hawaiian")),
};

function covLabel(t: ReturnType<typeof useI18n>["t"], key: string) {
  if (key === "age") return `${t.covariates.age} (${t.common.perSD})`;
  return t.covariates[key] ?? key;
}

/** Research question 1: which clinical and demographic factors affect survival time. */
export default function RiskFactors() {
  const { t, f, num, int, pct, pval, val, duration, lang } = useI18n();
  const reveal = useReveal<HTMLDivElement>([lang]);
  const [group, setGroup] = useState<GroupKey>("tumor_stage_group");

  const levels = ORDER[group].filter((lv) => km.groups[group]?.[lv]);
  const series: KMSeries[] = useMemo(
    () =>
      levels.map((lv, i) => {
        const c = km.groups[group][lv];
        return { key: `g${i}`, label: val(lv), color: SERIES[i % SERIES.length], s: c.s, until: c.until, atRisk: c.atRisk };
      }),
    [levels, group, val],
  );
  const lr = km.logrank[group];
  const pText = (p: number) => (p < 1e-10 ? p.toExponential(1).replace(".", lang === "id" ? "," : ".") : pval(p));

  const rows = coxA.map((r) => ({ ...r, label: covLabel(t, r.key) }));
  const sig = coxA.filter((r) => r.p < 0.05).length;

  return (
    <div ref={reveal}>
      <PageHeader title={t.risk.title} subtitle={t.risk.subtitle} />

      {/* 1. Kaplan–Meier by group + log-rank */}
      <div className="grid gap-4 xl:grid-cols-12">
        <Card data-reveal className="xl:col-span-8">
          <CardHeader title={f(t.survival.chartTitle, { group: t.groups[group].toLowerCase() })} />
          <CardBody>
            <div className="no-print mb-4 flex flex-wrap items-center gap-2">
              <span className="label-mono text-ink-3">{t.survival.groupBy}</span>
              <Segmented<GroupKey> size="sm" value={group} onChange={setGroup} options={(Object.keys(ORDER) as GroupKey[]).map((g) => ({ value: g, label: t.groups[g] }))} />
            </div>
            <KMChart grid={km.grid} series={series} height={330} valueFormat={(v) => pct(v, 1)} />
            <AtRiskTable series={series} ticks={km.ticks} />
          </CardBody>
        </Card>

        <div className="grid content-start gap-4 xl:col-span-4">
          {lr && (
            <Card data-reveal>
              <CardHeader title={t.survival.logrankTitle} />
              <CardBody className="pt-3">
                <div className="flex items-end justify-between">
                  <div>
                    <div className="num text-[30px] font-semibold leading-none tracking-[-0.03em]">χ² {num(lr.stat, 1)}</div>
                    <div className="num mt-1.5 text-[12px] text-ink-3">df {lr.df}</div>
                  </div>
                  <div className="text-right">
                    <div className="label-mono text-ink-3">p</div>
                    <div className="num text-[16px] font-semibold">{pText(lr.p)}</div>
                  </div>
                </div>
                <Note className="mt-3">{lr.p < 0.05 ? t.survival.logrankSig : t.survival.logrankNs}</Note>
              </CardBody>
            </Card>
          )}
          <Card data-reveal>
            <CardHeader title={t.survival.mediansTitle} />
            <CardBody className="pt-2">
              <Table>
                <thead>
                  <tr>
                    <Th>{t.common.group}</Th>
                    <Th align="right">n</Th>
                    <Th align="right">{t.common.median}</Th>
                    <Th align="right">{f(t.survival.sAt, { y: 5 })}</Th>
                  </tr>
                </thead>
                <tbody>
                  {levels.map((lv, i) => {
                    const c = km.groups[group][lv];
                    return (
                      <tr key={lv}>
                        <Td>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="inline-block h-[3px] w-3 rounded-full" style={{ background: SERIES[i % SERIES.length] }} />
                            <span className="max-w-[110px] truncate">{val(lv)}</span>
                          </span>
                        </Td>
                        <Td align="right" mono>
                          {int(c.n)}
                        </Td>
                        <Td align="right" mono>
                          {c.median ? duration(c.median) : "–"}
                        </Td>
                        <Td align="right" mono>
                          {c.at["5"] === null ? "–" : pct(c.at["5"], 1)}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </CardBody>
          </Card>
        </div>
      </div>

      {/* 2. Cox PH hazard ratios */}
      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <Card data-reveal className="xl:col-span-8">
          <CardHeader title={t.risk.forestTitle} desc={t.risk.forestDesc} />
          <CardBody>
            <ForestPlot rows={rows} min={0.25} max={64} />
          </CardBody>
        </Card>
        <div className="grid content-start gap-4 xl:col-span-4">
          <Card data-reveal>
            <CardHeader title={t.risk.fitTitle} />
            <CardBody className="divide-y divide-line pt-2">
              <KV k={t.risk.sigCount} v={`${sig} / ${coxA.length}`} />
              <KV k={t.risk.within} v={num(coxAFit.cIndexTestWithin, 3)} />
              <KV k={t.risk.pooled} v={num(coxBFit.cIndexTest, 3)} />
              <KV k="n" v={`${int(8744)} · ${int(2835)} ${t.common.events}`} />
            </CardBody>
          </Card>
          <Card data-reveal>
            <CardHeader title={t.risk.interpretTitle} />
            <CardBody className="space-y-2.5 pt-3 text-[13px] leading-relaxed text-ink-2">
              <p>{t.risk.interpret1}</p>
              <p>{t.risk.interpret2}</p>
              <p>{t.risk.interpret3}</p>
            </CardBody>
          </Card>
          <Card data-reveal>
            <CardHeader title={t.risk.assumptionTitle} />
            <CardBody className="pt-3 text-[13px] leading-relaxed text-ink-2">{t.risk.assumptionBody}</CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
