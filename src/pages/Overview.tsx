import { motion } from "motion/react";
import { ArrowRight, ArrowUpRight, CheckCircle } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n";
import { useRouter, type Page } from "@/lib/router";
import { cohort, km } from "@/data";
import { kmSummary, evaluation, targets } from "@/data/research";
import { Button, Card, CardBody, CardHeader } from "@/components/ui/primitives";
import { CountUp, PageHeader, StatTile, useReveal } from "@/components/common/bits";
import { AtRiskTable, KMChart } from "@/components/charts/KMChart";

export default function Overview() {
  const { t, f, num, int, pct, lang } = useI18n();
  const { go } = useRouter();
  const reveal = useReveal<HTMLDivElement>([lang]);

  const s5 = km.overall.at["5"] ?? kmSummary.at[2].s;
  const kmSeries = [{ key: "overall", label: t.overview.heroSub, color: "var(--chart-1)", s: km.overall.s, lo: km.overall.lo, hi: km.overall.hi, until: km.overall.until, atRisk: km.overall.atRisk }];

  const targetsList = [
    { label: t.overview.tC, value: t.overview.tCValue, ok: evaluation.cindex[0].c >= targets.cTarget },
    { label: t.overview.tIbs, value: t.overview.tIbsValue, ok: targets.bestIbs < targets.kmIbs },
    { label: t.overview.tSig, value: t.overview.tSigValue, ok: targets.significant > 0 },
    { label: t.overview.tShap, value: t.overview.tShapValue, ok: targets.shapConsistent.length >= 3 },
    { label: t.overview.tDash, value: t.overview.tDashValue, ok: true },
  ];

  const questions: { page: Page; q: string; a: string }[] = [
    { page: "risk", q: t.about.q1, a: t.overview.rq1Answer },
    { page: "models", q: t.about.q2, a: t.overview.rq2Answer },
    { page: "shap", q: t.about.q3, a: t.overview.rq3Answer },
  ];

  return (
    <div ref={reveal}>
      <PageHeader
        eyebrow={`TCGA Pan-Cancer · n = ${int(cohort.n)}`}
        title={t.overview.title}
        subtitle={t.overview.subtitle}
        actions={
          <Button variant="primary" onClick={() => go("predict")}>
            {t.overview.openPredict}
            <ArrowRight size={15} />
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.overview.kPatients} value={<CountUp value={cohort.n} format={(v) => int(Math.round(v))} />} sub={f(t.overview.kPatientsSub, { types: cohort.types })} />
        <StatTile label={t.overview.kDeaths} value={<CountUp value={cohort.events} format={(v) => int(Math.round(v))} />} sub={f(t.overview.kDeathsSub, { rate: num(cohort.eventRate, 1) })} />
        <StatTile
          label={t.overview.kFollow}
          value={<CountUp value={cohort.medianFollowUp / 365.25} format={(v) => `${num(v, 1)} ${t.common.yearShort}`} />}
          sub={`${int(cohort.medianFollowUp)} ${t.common.days}, ${t.overview.kFollowSub}`}
        />
        <StatTile accent label={t.overview.kBest} value={<CountUp value={evaluation.cindex[0].c} format={(v) => num(v, 3)} />} sub={t.overview.kBestSub} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <Card data-reveal className="xl:col-span-8">
          <CardHeader title={t.overview.kmTitle} desc={t.overview.kmDesc} />
          <CardBody>
            <div className="mb-4 flex flex-wrap items-end gap-x-8 gap-y-3">
              <div>
                <div className="label-mono text-ink-3">{t.overview.heroLabel}</div>
                <CountUp value={s5 * 100} format={(v) => `${num(v, 1)}%`} className="num mt-1 block text-[52px] font-semibold leading-none tracking-[-0.03em] text-ink" />
                <div className="num mt-1 text-[12px] text-ink-3">
                  {t.common.ci95} {num(kmSummary.at[2].lo * 100, 1)}–{num(kmSummary.at[2].hi * 100, 1)}%
                </div>
              </div>
              <div className="flex gap-6 pb-1">
                {kmSummary.at
                  .filter((a) => a.y !== 5)
                  .map((a) => (
                    <div key={a.y}>
                      <div className="label-mono text-ink-3">
                        S({a.y} {t.common.yearShort})
                      </div>
                      <div className="num text-[18px] font-semibold text-ink">{pct(a.s, 1)}</div>
                    </div>
                  ))}
              </div>
            </div>
            <KMChart grid={km.grid} series={kmSeries} showCI height={260} legend={false} valueFormat={(v) => pct(v, 1)} />
            <AtRiskTable series={kmSeries} ticks={km.ticks} />
          </CardBody>
        </Card>

        <Card data-reveal className="xl:col-span-4">
          <CardHeader title={t.overview.targetsTitle} desc={t.overview.targetsDesc} />
          <CardBody className="pt-2">
            <ul>
              {targetsList.map((x, i) => (
                <motion.li
                  key={x.label}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.15 + i * 0.06 }}
                  className="flex items-start gap-3 border-b border-dashed border-line py-3 last:border-b-0"
                >
                  <CheckCircle size={18} weight="fill" className={x.ok ? "mt-0.5 shrink-0 text-good" : "mt-0.5 shrink-0 text-ink-4"} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] text-ink">{x.label}</div>
                    <div className="num mt-0.5 text-[12px] text-ink-3">{x.value}</div>
                  </div>
                </motion.li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>

      <div className="mt-6 mb-3 flex items-center gap-3">
        <h2 className="label-mono text-ink-3">{t.overview.rqTitle}</h2>
        <span className="h-px flex-1 bg-line" />
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        {questions.map((x, i) => (
          <motion.button
            key={x.page}
            data-reveal
            onClick={() => go(x.page)}
            whileHover={{ y: -2 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            className="panel group flex flex-col p-4 text-left transition-colors hover:border-[var(--accent-line)]"
          >
            <div className="flex items-center justify-between">
              <span className="label-mono text-accent">{f(t.overview.rqLabel, { n: i + 1 })}</span>
              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-ink-3 transition group-hover:text-accent">
                {t.nav[x.page]}
                <ArrowUpRight size={13} />
              </span>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-3">{x.q}</p>
            <p className="mt-auto pt-3 text-[14px] font-semibold leading-snug tracking-[-0.01em] text-ink">{x.a}</p>
          </motion.button>
        ))}
      </div>
    </div>
  );
}
