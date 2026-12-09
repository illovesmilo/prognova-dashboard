import { motion } from "motion/react";
import { Article, Certificate, MonitorPlay } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n";
import { meta } from "@/data/research";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/primitives";
import { KV, Note, PageHeader, useReveal } from "@/components/common/bits";

export default function About() {
  const { t, lang } = useI18n();
  const reveal = useReveal<HTMLDivElement>([lang]);
  const outputs = [
    { I: Article, title: t.about.outArticle, desc: t.about.outArticleDesc, status: t.about.stUnderReview, tone: "warn" as const },
    { I: MonitorPlay, title: t.about.outDash, desc: t.about.outDashDesc, status: t.about.stBuilt, tone: "good" as const },
    { I: Certificate, title: t.about.outHki, desc: t.about.outHkiDesc, status: t.about.stRegistered, tone: "accent" as const },
  ];
  return (
    <div ref={reveal}>
      <PageHeader eyebrow={t.about.subtitle} title={t.about.title} subtitle={t.app.longTitle} />
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="grid content-start gap-4 xl:col-span-8">
          <Card data-reveal>
            <CardHeader title={t.about.background} />
            <CardBody className="pt-3 text-[14px] leading-relaxed text-ink-2">{t.about.backgroundBody}</CardBody>
          </Card>
          <Card data-reveal>
            <CardHeader title={t.about.questions} />
            <CardBody className="pt-3">
              <ol className="space-y-2.5">
                {[t.about.q1, t.about.q2, t.about.q3].map((q, i) => (
                  <motion.li key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.08 }} className="flex gap-3 text-[14px] text-ink-2">
                    <span className="num grid size-6 shrink-0 place-items-center rounded-md bg-accent-soft text-[12px] font-semibold text-accent">{String.fromCharCode(97 + i)}</span>
                    {q}
                  </motion.li>
                ))}
              </ol>
            </CardBody>
          </Card>
          <Card data-reveal>
            <CardHeader title={t.about.method} />
            <CardBody className="pt-3 text-[14px] leading-relaxed text-ink-2">{t.about.methodBody}</CardBody>
          </Card>
          <Card data-reveal>
            <CardHeader title={t.about.outputs} />
            <CardBody className="grid gap-3 pt-3 md:grid-cols-3">
              {outputs.map(({ I, title, desc, status, tone }) => (
                <div key={title} className="rounded-xl border border-line p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="grid size-8 place-items-center rounded-lg bg-surface-2 text-ink-2">
                      <I size={17} />
                    </span>
                    <Badge tone={tone}>{status}</Badge>
                  </div>
                  <div className="mt-3 text-[14px] font-semibold text-ink">{title}</div>
                  <div className="mt-0.5 text-[12px] text-ink-3">{desc}</div>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
        <div className="grid content-start gap-4 xl:col-span-4">
          <Card data-reveal>
            <CardHeader title={t.about.team} />
            <CardBody className="divide-y divide-line pt-2">
              <KV k={t.about.researcher} v={<span className="font-sans">{meta.researcher}</span>} />
              <KV k={t.about.supervisor} v={<span className="font-sans">{meta.supervisor}</span>} />
              <KV k={t.about.partner} v={<span className="font-sans">{meta.partner}</span>} />
              <KV k={t.about.funding} v={<span className="font-sans">{meta.funding}</span>} />
              <KV k={t.about.period} v={<span className="font-sans">{meta.period}</span>} />
            </CardBody>
          </Card>
          <Card data-reveal>
            <CardHeader title={t.about.dataSource} />
            <CardBody className="pt-3 text-[13px] text-ink-2">
              <div className="font-medium text-ink">{meta.dataset}</div>
              <div className="mt-1 break-all text-[12px] text-ink-3">{meta.datasetUrl}</div>
            </CardBody>
          </Card>
          <Card data-reveal>
            <CardHeader title={t.about.tech} />
            <CardBody className="pt-3 text-[13px] leading-relaxed text-ink-2">{t.about.techBody}</CardBody>
          </Card>
          <Note>{t.about.sdg}</Note>
          <Note tone="warn">{t.app.disclaimer}</Note>
        </div>
      </div>
    </div>
  );
}
