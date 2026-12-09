import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ArrowLeft, ArrowRight, CheckCircle, CircleNotch, Database, DownloadSimple, FileArrowUp, FloppyDisk, Flask, Play, Table as TableIcon, UploadSimple } from "@phosphor-icons/react";
import demoCsv from "@/data/demo-rs-sintetis.csv?raw";
import { useI18n } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { ModelKey } from "@/data/research";
import { evaluation } from "@/data/research";
import { MODEL_KEYS } from "@/lib/models/engine";
import { MAX_BYTES, parseFile, parseText, type Parsed } from "@/lib/dataset/parse";
import { detectMapping, guessDeathValues, normCancer, normSex, normStage, type Field, type Mapping, type TimeUnit } from "@/lib/dataset/mapping";
import { availableCovariates, coxOnDataset, groupCurves, prepare, summarize, validate, YEAR_TICKS, type CovKey } from "@/lib/dataset/analyze";
import { Badge, Button, Card, CardBody, CardHeader, Checkbox, Input, Segmented, Select, Table, Tabs, Td, Th } from "@/components/ui/primitives";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { EmptyState, KV, Note, PageHeader, StatTile } from "@/components/common/bits";
import { AtRiskTable, KMChart, type KMSeries } from "@/components/charts/KMChart";
import { ForestPlot } from "@/components/charts/ForestPlot";
import { useToast } from "@/components/common/toast";
import { MODEL_COLOR, SERIES, cn, downloadText, toCsv } from "@/lib/utils";

type Step = 1 | 2 | 3;
const FIELDS: Field[] = ["time", "event", "age", "sex", "stage", "cancer", "race", "group"];

export default function Datasets() {
  const { t, f, int } = useI18n();
  const toast = useToast();
  const [step, setStep] = useState<Step>(1);
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [auto, setAuto] = useState<Mapping>({});
  const [unit, setUnit] = useState<TimeUnit>("days");
  const [deathValues, setDeathValues] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(
    (p: Parsed, meta: { name: string; size: number }) => {
      if (!p.rows.length || !p.columns.length) {
        toast(f(t.data.fileError, { msg: "0 rows" }), "error");
        return;
      }
      const { mapping: m, unit: u } = detectMapping(p.columns, p.rows);
      if (!m.group && m.stage) m.group = m.stage;
      setParsed(p);
      setFile(meta);
      setMapping(m);
      setAuto(m);
      setUnit(u);
      setStep(2);
    },
    [f, t, toast],
  );

  const onFile = async (fl: File) => {
    if (fl.size > MAX_BYTES) return toast(t.data.tooLarge, "error");
    setBusy(true);
    try {
      load(await parseFile(fl), { name: fl.name, size: fl.size });
    } catch (e) {
      toast(f(t.data.fileError, { msg: (e as Error).message }), "error");
    } finally {
      setBusy(false);
    }
  };

  const eventValues = useMemo(() => {
    if (!parsed || !mapping.event) return [];
    const vals = new Map<string, number>();
    for (const r of parsed.rows) {
      const v = r[mapping.event];
      if (v === null || v === undefined || String(v).trim() === "") continue;
      const s = String(v).trim();
      vals.set(s, (vals.get(s) ?? 0) + 1);
      if (vals.size > 12) break;
    }
    return [...vals.entries()].sort((a, b) => b[1] - a[1]);
  }, [parsed, mapping.event]);

  useEffect(() => {
    setDeathValues(guessDeathValues(eventValues.map(([v]) => v)));
  }, [eventValues]);

  return (
    <div>
      <PageHeader title={t.data.title} subtitle={t.data.subtitle} />
      <Note tone="warn" className="mb-4"><span className="font-semibold text-ink">{t.data.modelAlertTitle}</span> {t.data.modelAlertBody}</Note>
      <Stepper step={step} onStep={(s) => (s < step || (s === 3 && parsed) ? setStep(s) : null)} />

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.22 }}>
          {step === 1 && (
            <div className="grid gap-4 xl:grid-cols-12">
              <Card className="xl:col-span-7">
                <CardBody className="p-5">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDrag(true);
                    }}
                    onDragLeave={() => setDrag(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDrag(false);
                      const fl = e.dataTransfer.files?.[0];
                      if (fl) void onFile(fl);
                    }}
                    className={cn(
                      "relative grid place-items-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-colors",
                      drag ? "border-accent bg-accent-soft" : "border-line-strong bg-surface-2/50",
                    )}
                  >
                    <motion.div
                      animate={drag ? { y: -4, scale: 1.05 } : { y: 0, scale: 1 }}
                      className="grid size-14 place-items-center rounded-2xl border border-line bg-surface text-accent shadow-sm"
                    >
                      {busy ? <CircleNotch size={26} className="animate-spin" /> : <FileArrowUp size={26} weight="duotone" />}
                    </motion.div>
                    <div className="mt-4 text-[15px] font-semibold text-ink">{busy ? t.data.parsing : t.data.dropTitle}</div>
                    <div className="mt-1 text-[13px] text-ink-3">{t.data.dropHint}</div>
                    <div className="mt-5 flex flex-wrap justify-center gap-2">
                      <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={busy}>
                        <UploadSimple size={16} />
                        {t.data.choose}
                      </Button>
                      <Button variant="secondary" onClick={() => load(parseText(demoCsv), { name: "demo-rs-sintetis.csv", size: demoCsv.length })} disabled={busy}>
                        <Flask size={16} />
                        {t.data.sample}
                      </Button>
                    </div>
                    <input
                      ref={inputRef}
                      type="file"
                      accept=".csv,.tsv,.txt,.xlsx,.xls,.json"
                      className="hidden"
                      onChange={(e) => {
                        const fl = e.target.files?.[0];
                        if (fl) void onFile(fl);
                        e.target.value = "";
                      }}
                    />
                  </div>
                  <p className="mt-3 text-[12px] text-ink-3">{t.data.sampleNote}</p>
                </CardBody>
              </Card>
              <MyDatasets className="xl:col-span-5" />
            </div>
          )}

          {step === 2 && parsed && (
            <MapStep
              parsed={parsed}
              file={file!}
              mapping={mapping}
              auto={auto}
              setMapping={setMapping}
              unit={unit}
              setUnit={setUnit}
              eventValues={eventValues}
              deathValues={deathValues}
              setDeathValues={setDeathValues}
              onBack={() => setStep(1)}
              onRun={() => setStep(3)}
            />
          )}

          {step === 3 && parsed && <Results parsed={parsed} file={file!} mapping={mapping} unit={unit} deathValues={deathValues} onBack={() => setStep(2)} onNew={() => setStep(1)} />}
        </motion.div>
      </AnimatePresence>
      <div className="mt-2 text-right text-[12px] text-ink-4">{parsed ? `${file?.name} · ${f(t.data.rows, { n: int(parsed.rows.length) })}` : ""}</div>
    </div>
  );
}

function Stepper({ step, onStep }: { step: Step; onStep: (s: Step) => void }) {
  const { t } = useI18n();
  const items: [Step, string][] = [
    [1, t.data.step1],
    [2, t.data.step2],
    [3, t.data.step3],
  ];
  return (
    <div className="no-print mb-5 flex items-center gap-2">
      {items.map(([s, label], i) => (
        <div key={s} className="flex items-center gap-2">
          <button
            onClick={() => onStep(s)}
            className={cn(
              "flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium transition",
              step === s ? "border-accent bg-accent-soft text-accent" : step > s ? "border-line bg-surface text-ink-2" : "border-line bg-surface-2 text-ink-4",
            )}
          >
            <span
              className={cn(
                "num grid size-5 place-items-center rounded-full text-[12px]",
                step > s ? "bg-accent text-accent-ink" : step === s ? "bg-accent text-accent-ink" : "bg-surface-3 text-ink-3",
              )}
            >
              {step > s ? <CheckCircle size={14} weight="fill" /> : s}
            </span>
            {label}
          </button>
          {i < items.length - 1 && <div className="relative h-px w-8 bg-line sm:w-14">{step > s && <motion.div layoutId={`bar-${s}`} className="absolute inset-0 bg-accent" />}</div>}
        </div>
      ))}
    </div>
  );
}

function MyDatasets({ className }: { className?: string }) {
  const { t, int, num, dateShort } = useI18n();
  const { datasets, me } = useStore();
  const mine = datasets.filter((d) => d.userId === me?.id);
  const tone = { pending: "warn", approved: "good", rejected: "critical" } as const;
  const label = { pending: t.admin.statusPending, approved: t.admin.statusApproved, rejected: t.admin.statusRejected };
  return (
    <Card className={className}>
      <CardHeader title={t.data.myDatasets} />
      <CardBody className="pt-2">
        {!mine.length ? (
          <EmptyState icon={<Database size={22} />} title={t.data.noDatasets} />
        ) : (
          <div className="space-y-2">
            {mine.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-ink">{d.name}</div>
                  <div className="num text-[12px] text-ink-3">
                    {dateShort(d.uploadedAt)} · n {int(d.used)} · C {d.cExternal?.cox ? num(d.cExternal.cox, 3) : "–"}
                  </div>
                </div>
                <Badge tone={tone[d.status]}>{label[d.status]}</Badge>
              </div>
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function MapStep(props: {
  parsed: Parsed;
  file: { name: string; size: number };
  mapping: Mapping;
  auto: Mapping;
  setMapping: (m: Mapping) => void;
  unit: TimeUnit;
  setUnit: (u: TimeUnit) => void;
  eventValues: [string, number][];
  deathValues: string[];
  setDeathValues: (v: string[]) => void;
  onBack: () => void;
  onRun: () => void;
}) {
  const { t, f, int, val } = useI18n();
  const { parsed, mapping, auto, setMapping, unit, setUnit, eventValues, deathValues, setDeathValues } = props;
  const fieldLabel: Record<Field, string> = {
    time: t.data.fTime,
    event: t.data.fEvent,
    age: t.data.fAge,
    sex: t.data.fSex,
    stage: t.data.fStage,
    cancer: t.data.fCancer,
    race: t.data.fRace,
    group: t.data.fGroup,
  };
  const opts = [{ value: "", label: t.data.notMapped }, ...parsed.columns.map((c) => ({ value: c, label: c }))];
  const ready = !!mapping.time && !!mapping.event && deathValues.length > 0;

  const normPreview = useMemo(() => {
    const out: { field: string; key: Field; raw: string; norm: string | null }[] = [];
    const add = (field: Field, fn: (v: string) => string | null) => {
      const col = mapping[field];
      if (!col) return;
      const seen = new Set<string>();
      for (const r of parsed.rows) {
        const raw = r[col];
        if (raw === null || raw === undefined) continue;
        const s = String(raw).trim();
        if (!s || seen.has(s)) continue;
        seen.add(s);
        out.push({ field: fieldLabel[field], key: field, raw: s, norm: fn(s) });
        if (seen.size >= 6) break;
      }
    };
    add("sex", (v) => normSex(v));
    add("stage", (v) => normStage(v));
    add("cancer", (v) => normCancer(v));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, mapping.sex, mapping.stage, mapping.cancer]);

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader
          title={t.data.previewTitle}
          desc={`${props.file.name}${parsed.sheet ? ` · ${parsed.sheet}` : ""} · ${f(t.data.rows, { n: int(parsed.rows.length) })} · ${f(t.data.cols, { n: parsed.columns.length })}`}
        />
        <CardBody className="pt-3">
          <div className="max-h-[260px] overflow-auto rounded-xl border border-line">
            <table className="w-full text-[12px]">
              <thead className="sticky top-0 bg-surface-2">
                <tr>
                  {parsed.columns.slice(0, 18).map((c) => {
                    const mappedAs = (Object.entries(mapping) as [Field, string][]).find(([, col]) => col === c)?.[0];
                    return (
                      <th key={c} className="whitespace-nowrap border-b border-line px-3 py-2 text-left font-semibold text-ink-2">
                        {c}
                        {mappedAs && <span className="ml-1.5 rounded bg-accent-soft px-1 text-[12px] font-medium text-accent">{fieldLabel[mappedAs]}</span>}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {parsed.rows.slice(0, 8).map((r, i) => (
                  <tr key={i} className="border-b border-line last:border-0">
                    {parsed.columns.slice(0, 18).map((c) => (
                      <td key={c} className="num max-w-[200px] truncate whitespace-nowrap px-3 py-1.5 text-ink-3">
                        {r[c] === null || r[c] === undefined ? "" : String(r[c])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader title={t.data.mapTitle} desc={t.data.mapDesc} />
          <CardBody className="grid gap-3 pt-3 sm:grid-cols-2">
            {FIELDS.map((fld) => (
              <div key={fld} className="grid gap-1.5">
                <div className="flex items-center justify-between text-[13px] font-medium text-ink-2">
                  <span>
                    {fieldLabel[fld]} {(fld === "time" || fld === "event") && <span className="text-critical">*</span>}
                  </span>
                  {auto[fld] && auto[fld] === mapping[fld] && <span className="text-[12px] font-normal text-accent">{t.data.autoDetected}</span>}
                </div>
                <Select value={mapping[fld] ?? ""} onChange={(v) => setMapping({ ...mapping, [fld]: v || undefined })} options={opts} ariaLabel={fieldLabel[fld]} />
              </div>
            ))}
            <div className="grid gap-1.5 sm:col-span-2">
              <span className="text-[13px] font-medium text-ink-2">{t.data.fTimeUnit}</span>
              <Segmented<TimeUnit>
                value={unit}
                onChange={setUnit}
                size="sm"
                options={[
                  { value: "days", label: t.data.unitDays },
                  { value: "months", label: t.data.unitMonths },
                  { value: "years", label: t.data.unitYears },
                ]}
              />
            </div>
            {mapping.event && (
              <div className="grid gap-2 sm:col-span-2">
                <span className="text-[13px] font-medium text-ink-2">{t.data.fEventValues}</span>
                <div className="flex flex-wrap gap-3">
                  {eventValues.map(([v, n]) => (
                    <Checkbox
                      key={v}
                      checked={deathValues.includes(v)}
                      onChange={(c) => setDeathValues(c ? [...deathValues, v] : deathValues.filter((x) => x !== v))}
                      label={
                        <span>
                          <span className="num font-medium text-ink">{v}</span> <span className="num text-ink-4">({int(n)})</span>
                        </span>
                      }
                    />
                  ))}
                </div>
              </div>
            )}
          </CardBody>
        </Card>
        <Card className="xl:col-span-5">
          <CardHeader title={t.data.normTitle} desc={t.data.normDesc} />
          <CardBody className="pt-2">
            {normPreview.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>{t.common.variable}</Th>
                    <Th>{t.common.value}</Th>
                    <Th>PROGNOVA</Th>
                  </tr>
                </thead>
                <tbody>
                  {normPreview.map((r, i) => (
                    <tr key={i}>
                      <Td className="text-[12px] text-ink-3">{r.field}</Td>
                      <Td className="text-[13px] text-ink">{r.raw}</Td>
                      <Td className="text-[13px]">{r.norm ? <span className="text-ink">{r.key === "cancer" ? r.norm : val(r.norm)}</span> : <Badge tone="warn">{t.data.unmatched}</Badge>}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <div className="py-8 text-center text-[13px] text-ink-3">—</div>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={props.onBack}>
          <ArrowLeft size={16} />
          {t.common.back}
        </Button>
        <div className="flex items-center gap-3">
          {!ready && <span className="text-[13px] text-warn">{t.data.needTimeEvent}</span>}
          <Button variant="primary" size="lg" disabled={!ready} onClick={props.onRun}>
            <Play size={16} weight="fill" />
            {t.data.run}
          </Button>
        </div>
      </div>
    </div>
  );
}

type RTab = "summary" | "groups" | "cox" | "validate";

function Results({
  parsed,
  file,
  mapping,
  unit,
  deathValues,
  onBack,
  onNew,
}: {
  parsed: Parsed;
  file: { name: string; size: number };
  mapping: Mapping;
  unit: TimeUnit;
  deathValues: string[];
  onBack: () => void;
  onNew: () => void;
}) {
  const { t, f, num, int, pct, pval, duration, val } = useI18n();
  const { addDataset } = useStore();
  const toast = useToast();
  const [tab, setTab] = useState<RTab>("summary");
  const [saved, setSaved] = useState(false);
  const [name, setName] = useState(file.name.replace(/\.[^.]+$/, ""));
  const [strataModel, setStrataModel] = useState<ModelKey>("cox");

  const prep = useMemo(() => prepare(parsed.rows, mapping, unit, deathValues), [parsed, mapping, unit, deathValues]);
  const summary = useMemo(() => (prep.recs.length >= 5 ? summarize(prep.recs) : null), [prep]);
  const groups = useMemo(() => (summary && mapping.group ? groupCurves(prep.recs, summary.grid, "group", t.data.other) : null), [summary, prep, mapping.group, t.data.other]);
  const available = useMemo(() => availableCovariates(prep.recs, mapping), [prep, mapping]);
  const [covs, setCovs] = useState<CovKey[]>(available.filter((c) => c !== "group" && c !== "race"));
  const cox = useMemo(() => coxOnDataset(prep.recs, covs, t.data.other), [prep, covs, t.data.other]);
  const valid = useMemo(() => (summary ? validate(prep.recs, summary.grid) : null), [prep, summary]);

  if (!summary) return <EmptyState icon={<Database size={22} />} title={t.common.empty} action={<Button onClick={onBack}>{t.common.back}</Button>} />;

  const maxDays = summary.grid[summary.grid.length - 1];
  const overallSeries: KMSeries[] = [
    { key: "all", label: name, color: "var(--chart-1)", s: summary.overall.s, lo: summary.overall.lo, hi: summary.overall.hi, until: summary.overall.until, atRisk: summary.overall.atRisk },
  ];
  const groupSeries: KMSeries[] = groups
    ? groups.curves.map((c, i) => ({ key: `g${i}`, label: mapping.group === mapping.stage ? val(c.level) : c.level, color: SERIES[i % SERIES.length], s: c.s, until: c.until, atRisk: c.atRisk }))
    : [];

  const covLabel = (k: string) => {
    if (k.startsWith("age")) return `${t.vars.age} (/10 ${t.common.yearShort})`;
    const [key, lv] = k.split(":");
    const base = key === "group" ? (mapping.group ?? "") : key === "stage" ? t.vars.tumor_stage_group : key === "cancer" ? t.vars.cancer_type : (t.vars[key] ?? key);
    return `${base}: ${key === "cancer" ? lv : val(lv)}`;
  };

  const save = () => {
    addDataset({
      name: name.trim() || file.name,
      fileName: file.name,
      rows: prep.qc.read,
      used: prep.qc.used,
      events: summary.events,
      medianOS: summary.overall.median,
      s5: summary.overall.s5,
      cExternal: valid ? valid.cindex : null,
      mapping: Object.fromEntries(Object.entries(mapping).filter(([, v]) => v)) as Record<string, string>,
    });
    setSaved(true);
    toast(t.data.savedRegistry);
  };

  const downloadPred = () => {
    if (!valid) return;
    downloadText(
      `prognova-prediksi-${name}.csv`,
      toCsv(
        valid.scored.map((r, i) => ({
          baris: r.i + 1,
          waktu_hari: Math.round(r.time),
          event: r.event,
          usia: r.patient.age,
          jenis_kelamin: r.patient.sex,
          stadium: r.patient.tumor_stage_group,
          jenis_kanker: r.patient.cancer_type,
          risk_cox: valid.risk.cox[i].toFixed(4),
          risk_sst: valid.risk.sst[i].toFixed(4),
          risk_deepsurv: valid.risk.deepsurv[i].toFixed(4),
        })),
      ),
    );
  };

  const calCfg: ChartConfig = {
    observed: { label: t.models.observed, color: "var(--chart-muted)" },
    cox: { label: t.modelNames.cox, color: MODEL_COLOR.cox },
    sst: { label: "SST", color: MODEL_COLOR.sst },
    deepsurv: { label: t.modelNames.deepsurv, color: MODEL_COLOR.deepsurv },
  };

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.data.qcRead} value={<span className="num">{int(prep.qc.read)}</span>} sub={f(t.data.qcSub, { missing: int(prep.qc.missing), nonpos: int(prep.qc.nonPositive) })} />
        <StatTile
          accent
          label={t.data.qcUsed}
          value={<span className="num">{int(prep.qc.used)}</span>}
          sub={`${int(summary.events)} ${t.common.deaths} (${num((summary.events / prep.qc.used) * 100, 1)}%)`}
        />
        <StatTile label={t.common.median} value={<span className="num text-[22px]">{summary.overall.median ? duration(summary.overall.median) : t.common.notReached}</span>} sub="OS" />
        <StatTile label={t.overview.kFollow} value={<span className="num text-[22px]">{duration(summary.followUp)}</span>} sub={t.overview.kFollowSub} />
      </div>

      <Tabs<RTab>
        value={tab}
        onChange={setTab}
        items={[
          { value: "summary" as RTab, label: t.data.tabSummary },
          ...(groups && groups.curves.length > 1 ? [{ value: "groups" as RTab, label: t.data.tabGroups }] : []),
          { value: "cox" as RTab, label: t.data.tabCox },
          { value: "validate" as RTab, label: t.data.tabValidate },
        ]}
      />

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          {tab === "summary" && (
            <div className="grid gap-4 xl:grid-cols-12">
              <Card className="xl:col-span-8">
                <CardHeader title={t.data.kmTitle} />
                <CardBody>
                  <KMChart grid={summary.grid} series={overallSeries} showCI maxDays={maxDays} height={300} legend={false} valueFormat={(v) => pct(v, 1)} />
                  <AtRiskTable series={overallSeries} ticks={YEAR_TICKS} maxDays={maxDays} />
                </CardBody>
              </Card>
              <Card className="xl:col-span-4">
                <CardHeader title={t.data.tabSummary} />
                <CardBody className="divide-y divide-line pt-2">
                  <KV k="S(1)" v={summary.overall.s1 === null ? "–" : pct(summary.overall.s1, 1)} />
                  <KV k="S(3)" v={summary.overall.s3 === null ? "–" : pct(summary.overall.s3, 1)} />
                  <KV k="S(5)" v={summary.overall.s5 === null ? "–" : pct(summary.overall.s5, 1)} />
                  <KV k={t.common.median} v={summary.overall.median ? duration(summary.overall.median) : t.common.notReached} />
                  <KV k={t.common.censored} v={`${int(prep.qc.used - summary.events)} (${num(((prep.qc.used - summary.events) / prep.qc.used) * 100, 1)}%)`} />
                </CardBody>
              </Card>
            </div>
          )}

          {tab === "groups" &&
            (groups && groups.curves.length > 1 ? (
              <div className="grid gap-4 xl:grid-cols-12">
                <Card className="xl:col-span-8">
                  <CardHeader title={f(t.data.groupKmTitle, { g: mapping.group ?? "" })} />
                  <CardBody>
                    <KMChart grid={summary.grid} series={groupSeries} maxDays={maxDays} height={320} valueFormat={(v) => pct(v, 1)} />
                    <AtRiskTable series={groupSeries} ticks={YEAR_TICKS} maxDays={maxDays} />
                  </CardBody>
                </Card>
                <div className="grid content-start gap-4 xl:col-span-4">
                  {groups.logrank && (
                    <Card>
                      <CardHeader title={t.survival.logrankTitle} />
                      <CardBody className="pt-2">
                        <div className="num text-[26px] font-semibold">χ² {num(groups.logrank.stat, 2)}</div>
                        <div className="num text-[12px] text-ink-3">
                          df {groups.logrank.df} · p {pval(groups.logrank.p)}
                        </div>
                        <Note className="mt-3">{groups.logrank.p < 0.05 ? t.survival.logrankSig : t.survival.logrankNs}</Note>
                      </CardBody>
                    </Card>
                  )}
                  <Card>
                    <CardHeader title={t.survival.mediansTitle} />
                    <CardBody className="pt-2">
                      <Table>
                        <thead>
                          <tr>
                            <Th>{t.common.group}</Th>
                            <Th align="right">n</Th>
                            <Th align="right">{t.common.median}</Th>
                          </tr>
                        </thead>
                        <tbody>
                          {groupSeries.map((s, i) => (
                            <tr key={s.key}>
                              <Td>
                                <span className="inline-flex items-center gap-1.5">
                                  <span className="inline-block h-[3px] w-3 rounded-full" style={{ background: s.color }} />
                                  {s.label}
                                </span>
                              </Td>
                              <Td align="right" mono>
                                {int(groups.curves[i].n)}
                              </Td>
                              <Td align="right" mono>
                                {groups.curves[i].median ? duration(groups.curves[i].median) : t.common.notReached}
                              </Td>
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                    </CardBody>
                  </Card>
                </div>
              </div>
            ) : (
              <Card>
                <EmptyState icon={<TableIcon size={22} />} title={t.data.noGroup} action={<Button onClick={onBack}>{t.data.step2}</Button>} />
              </Card>
            ))}

          {tab === "cox" && (
            <Card>
              <CardHeader title={t.data.coxTitle} desc={t.data.coxDesc} />
              <CardBody>
                <div className="mb-4 flex flex-wrap items-center gap-4">
                  <span className="text-[13px] font-medium text-ink-2">{t.data.coxPick}:</span>
                  {available.map((c) => (
                    <Checkbox
                      key={c}
                      checked={covs.includes(c)}
                      onChange={(on) => setCovs(on ? [...covs, c] : covs.filter((x) => x !== c))}
                      label={c === "group" ? mapping.group : c === "stage" ? t.vars.tumor_stage_group : c === "cancer" ? t.vars.cancer_type : t.vars[c]}
                    />
                  ))}
                </div>
                {!covs.length ? (
                  <Note>{t.data.coxNone}</Note>
                ) : !cox ? (
                  <Note tone="warn">{t.data.coxFail}</Note>
                ) : (
                  <div className="grid gap-4 xl:grid-cols-12">
                    <div className="xl:col-span-8">
                      <ForestPlot rows={cox.names.map((n, i) => ({ key: n, label: covLabel(n), hr: cox.hr[i], lo: cox.lo[i], hi: cox.hi[i], p: cox.p[i] }))} min={0.125} max={16} />
                    </div>
                    <div className="xl:col-span-4">
                      <div className="divide-y divide-line rounded-xl border border-line px-3">
                        <KV k="n" v={int(cox.n)} />
                        <KV k={t.common.events} v={int(cox.events)} />
                        <KV k="C-index" v={num(cox.concordance, 3)} />
                        <KV k="log-lik" v={num(cox.loglik, 2)} />
                        {Object.entries(cox.reference).map(([k, v]) => (
                          <KV
                            key={k}
                            k={`${t.common.reference} ${k === "group" ? mapping.group : k === "stage" ? t.vars.tumor_stage_group : k === "cancer" ? t.vars.cancer_type : t.vars[k]}`}
                            v={<span className="font-sans">{k === "cancer" ? v : val(v)}</span>}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          {tab === "validate" &&
            (!valid ? (
              <Card>
                <EmptyState icon={<Flask size={22} />} title={t.data.validMissing} action={<Button onClick={onBack}>{t.data.step2}</Button>} />
              </Card>
            ) : (
              <div className="grid gap-4">
                <Card>
                  <CardHeader
                    title={t.data.validTitle}
                    desc={`${t.data.validDesc} ${f(t.data.rowsScored, { n: int(valid.n) })}.`}
                    actions={
                      <Button size="sm" onClick={downloadPred}>
                        <DownloadSimple size={15} />
                        {t.data.downloadPred}
                      </Button>
                    }
                  />
                  <CardBody className="grid gap-3 pt-3 md:grid-cols-3">
                    {MODEL_KEYS.map((m) => {
                      const ref = evaluation.cindex.find((c) => c.model === m)!.c;
                      return (
                        <div key={m} className="relative overflow-hidden rounded-xl border border-line p-3.5">
                          <div className="absolute inset-x-0 top-0 h-[3px]" style={{ background: MODEL_COLOR[m] }} />
                          <div className="text-[13px] text-ink-3">{t.modelNames[m]}</div>
                          <div className="num mt-1 text-[26px] font-semibold">{num(valid.cindex[m], 3)}</div>
                          <div className="num text-[12px] text-ink-4">
                            TCGA {num(ref, 3)} · Δ {valid.cindex[m] - ref >= 0 ? "+" : "−"}
                            {num(Math.abs(valid.cindex[m] - ref), 3)}
                          </div>
                        </div>
                      );
                    })}
                  </CardBody>
                </Card>
                <div className="grid gap-4 xl:grid-cols-12">
                  <Card className="xl:col-span-5">
                    <CardHeader title={t.data.calTitle} desc={t.models.calDesc.split(".")[0]} />
                    <CardBody>
                      <ChartContainer config={calCfg} className="aspect-auto h-[250px] w-full">
                        <BarChart
                          data={[365, 1095, 1826].map((_, i) => ({
                            h: `${[1, 3, 5][i]} ${t.common.yearShort}`,
                            observed: valid.calibration.cox[i].observed,
                            cox: valid.calibration.cox[i].predicted,
                            sst: valid.calibration.sst[i].predicted,
                            deepsurv: valid.calibration.deepsurv[i].predicted,
                          }))}
                          margin={{ top: 8, right: 8, left: 0 }}
                          barGap={2}
                        >
                          <CartesianGrid vertical={false} />
                          <XAxis dataKey="h" tickLine={false} />
                          <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickLine={false} axisLine={false} width={44} tickFormatter={(v) => num(v, 2)} />
                          <ChartTooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltipContent valueFormatter={(v) => pct(Number(v), 1)} />} />
                          {(["observed", "cox", "sst", "deepsurv"] as const).map((k) => (
                            <Bar key={k} dataKey={k} fill={`var(--color-${k})`} radius={[4, 4, 0, 0]} maxBarSize={16} />
                          ))}
                        </BarChart>
                      </ChartContainer>
                    </CardBody>
                  </Card>
                  <Card className="xl:col-span-7">
                    <CardHeader
                      title={f(t.data.tertileTitle, { model: t.modelNames[strataModel] })}
                      actions={
                        <Segmented<ModelKey> size="sm" value={strataModel} onChange={setStrataModel} options={MODEL_KEYS.map((m) => ({ value: m, label: m === "sst" ? "SST" : t.modelNames[m] }))} />
                      }
                    />
                    <CardBody>
                      <KMChart
                        grid={summary.grid}
                        maxDays={maxDays}
                        height={260}
                        valueFormat={(v) => pct(v, 1)}
                        series={valid.tertiles[strataModel].map((g, i) => ({
                          key: g.label,
                          label: t.models[g.label],
                          color: ["var(--chart-1)", "var(--chart-3)", "var(--chart-2)"][i],
                          s: g.curve.s,
                          until: g.curve.until,
                        }))}
                      />
                    </CardBody>
                  </Card>
                </div>
              </div>
            ))}
        </motion.div>
      </AnimatePresence>

      <Card className="no-print">
        <CardBody className="flex flex-wrap items-center justify-between gap-3 py-3.5">
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeft size={16} />
            {t.data.step2}
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} className="w-56" aria-label={t.admin.dsName} disabled={saved} />
            <Button variant="primary" onClick={save} disabled={saved}>
              {saved ? <CheckCircle size={16} weight="fill" /> : <FloppyDisk size={16} />}
              {t.data.saveRegistry}
            </Button>
            <Button variant="secondary" onClick={onNew}>
              {t.data.newUpload}
              <ArrowRight size={16} />
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
