import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { ArrowDown, ArrowUp, ArrowsClockwise, FloppyDisk, Printer, ShieldCheck, Warning, WarningOctagon, SealWarning, Minus, Plus } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { useRouter } from "@/lib/router";
import { cohort, km, STAGES, RACES } from "@/data";
import type { ModelKey } from "@/data/research";
import { MODEL_KEYS, VARS, explainRisk, explainSurvival, logRisk, medianFromCurve, riskPercentile, survivalAt, survivalFromRisk, type Patient, type VarKey } from "@/lib/models/engine";
import { Badge, Button, Card, CardBody, CardHeader, Combobox, Dialog, Field, Input, Segmented, Select, Switch, Textarea } from "@/components/ui/primitives";
import { ChartContainer, ChartLegendInteractive, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { CountUp, Note, PageHeader } from "@/components/common/bits";
import unesaLogo from "@/assets/unesa.png";
import { KMChart, type KMSeries } from "@/components/charts/KMChart";
import { useToast } from "@/components/common/toast";
import { MODEL_COLOR, SERIES, cn } from "@/lib/utils";

const DEFAULT: Patient = { age: 58, sex: "Female", tumor_stage_group: "Stage II", cancer_type: "BRCA", race: "White" };
const PRESETS: Record<"low" | "mid" | "high", Patient> = {
  low: { age: 47, sex: "Female", tumor_stage_group: "Stage I", cancer_type: "THCA", race: "Unknown" },
  mid: { age: 47, sex: "Male", tumor_stage_group: "Stage III", cancer_type: "LUSC", race: "White" },
  high: { age: 71, sex: "Male", tumor_stage_group: "Unknown", cancer_type: "GBM", race: "Asian" },
};
const HORIZONS = [182, 365, 548, 730, 913, 1095, 1278, 1461, 1643, 1826];

export type Band = "low" | "moderate" | "high" | "veryHigh";
export function bandOf(s5: number, th: { low: number; mid: number; high: number }): Band {
  if (s5 >= th.low) return "low";
  if (s5 >= th.mid) return "moderate";
  if (s5 >= th.high) return "high";
  return "veryHigh";
}
export const BAND_TONE: Record<Band, "good" | "warn" | "serious" | "critical"> = { low: "good", moderate: "warn", high: "serious", veryHigh: "critical" };
const BAND_ICON = { low: ShieldCheck, moderate: Warning, high: WarningOctagon, veryHigh: SealWarning };

export default function Predict() {
  const { t, f, num, pct, int, val, cancer, duration, dateTime, lang } = useI18n();
  const { settings, addPrediction, me } = useStore();
  const { takePatient } = useRouter();
  const toast = useToast();
  const [patient, setPatient] = useState<Patient>(DEFAULT);
  const [label, setLabel] = useState("");
  const [model, setModel] = useState<ModelKey>(settings.defaultModel);
  const [compare, setCompare] = useState(false);
  const [view, setView] = useState<"risk" | "time">("risk");
  const [saveOpen, setSaveOpen] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    const p = takePatient();
    if (p) setPatient(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const p = useDeferredValue(patient);
  const set = <K extends keyof Patient>(k: K, v: Patient[K]) => setPatient((cur) => ({ ...cur, [k]: v }));

  const result = useMemo(() => {
    const risks = Object.fromEntries(MODEL_KEYS.map((m) => [m, logRisk(m, p)])) as Record<ModelKey, number>;
    const curves = Object.fromEntries(MODEL_KEYS.map((m) => [m, survivalFromRisk(m, risks[m])])) as Record<ModelKey, number[]>;
    const r = risks[model];
    const s = { y1: survivalAt(model, r, 365), y3: survivalAt(model, r, 1095), y5: survivalAt(model, r, 1826) };
    const exp = explainRisk(model, p);
    const ss = explainSurvival(model, p, HORIZONS);
    return { risks, curves, s, median: medianFromCurve(curves[model]), percentile: riskPercentile(model, r), exp, ss };
  }, [p, model]);

  const band = bandOf(result.s.y5, settings.thresholds);
  const BandIcon = BAND_ICON[band];
  const typeInfo = cohort.byType.find((d) => d.code === p.cancer_type);

  // curves resampled on the monthly KM grid so they can share a chart with the reference KM
  const toKmGrid = (curve: number[]) => km.grid.map((d) => curve[Math.min(curve.length - 1, Math.floor(d / 15))]);
  const sameType = km.groups.cancer_type[p.cancer_type];
  const series: KMSeries[] = [
    ...(compare ? MODEL_KEYS : [model]).map((m) => ({ key: m, label: t.modelNames[m], color: MODEL_COLOR[m], s: toKmGrid(result.curves[m]), width: m === model ? 2.5 : 1.75 })),
    ...(sameType ? [{ key: "ref", label: f(t.predict.sameType, { type: p.cancer_type }), color: "var(--chart-muted)", s: sameType.s, until: sameType.until, dash: true }] : []),
  ];

  const phiSorted = (Object.entries(result.exp.phi) as [VarKey, number][]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const valueText = (v: VarKey) => (v === "age" ? `${p.age} ${t.common.years}` : v === "cancer_type" ? p.cancer_type : val(p[v] as string));
  const up = phiSorted.filter(([, v]) => v > 0);
  const down = phiSorted.filter(([, v]) => v < 0);
  const multiple = Math.exp(result.exp.value - result.exp.base);

  const survRows = HORIZONS.map((h, i) => {
    const row: Record<string, number> = { t: h };
    VARS.forEach((v) => (row[v] = result.ss.phi[v][i]));
    return row;
  });
  const varCfg: ChartConfig = Object.fromEntries(VARS.map((v, i) => [v, { label: t.vars[v], color: SERIES[i] }]));

  const save = () => {
    addPrediction({ label: label.trim(), note: note.trim(), patient: p, model, s1: result.s.y1, s3: result.s.y3, s5: result.s.y5, median: result.median, band });
    setSaveOpen(false);
    setNote("");
    toast(t.predict.saved);
  };

  const cancerOptions = useMemo(() => [...cohort.byType].sort((a, b) => a.code.localeCompare(b.code)).map((d) => ({ value: d.code, label: cancer(d.code), meta: `n ${int(d.n)}` })), [cancer, int]);

  return (
    <div>
      <div className="hidden print:block">
        <div className="flex items-center justify-between gap-6 border-b border-line pb-3">
          <div className="flex items-center gap-3">
            <img src={unesaLogo} alt="Universitas Negeri Surabaya" className="h-14 w-auto" />
            <div>
              <div className="text-[17px] font-semibold text-ink">PROGNOVA · {t.predict.title}</div>
              <div className="text-[12px] text-ink-3">{settings.hospital}</div>
            </div>
          </div>
          <div className="text-right text-[12px] text-ink-3">
            <div>{f(t.predict.printedBy, { name: me?.name ?? "", date: dateTime(new Date().toISOString()) })}</div>
            {label && (
              <div className="mt-0.5 text-ink-2">
                {t.predict.label}: {label}
              </div>
            )}
          </div>
        </div>
        <dl className="mb-5 mt-3 grid grid-cols-2 gap-x-8 gap-y-1.5 text-[12px]">
          {(
            [
              [t.predict.age, `${patient.age} ${t.common.years}`],
              [t.predict.sex, val(patient.sex)],
              [t.predict.stage, val(patient.tumor_stage_group)],
              [t.predict.cancer, `${patient.cancer_type} · ${cancer(patient.cancer_type)}`],
              [t.predict.race, val(patient.race)],
              [t.predict.model, t.modelNames[model]],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="flex gap-2">
              <dt className="w-28 shrink-0 text-ink-3">{k}</dt>
              <dd className="font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="print:hidden">
      <PageHeader
        title={t.predict.title}
        subtitle={t.predict.subtitle}
        actions={
          <>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer size={16} />
              {t.predict.print}
            </Button>
            <Button variant="primary" onClick={() => setSaveOpen(true)}>
              <FloppyDisk size={16} />
              {t.predict.save}
            </Button>
          </>
        }
      />
      </div>

      {me?.role === "patient" && (
        <Note className="mb-4">
          {lang === "en"
            ? `Based on the data you entered, about ${pct(result.s.y1, 0)} of patients with a similar profile are still alive after 1 year, ${pct(result.s.y3, 0)} after 3 years and ${pct(result.s.y5, 0)} after 5 years. Median survival estimate: ${result.median ? duration(result.median) : "more than 10 years"}. This is a statistical estimate from TCGA data, not a diagnosis. Discuss it with your doctor.`
            : lang === "zh"
              ? `根据您输入的资料，与您情况相似的患者中，约 ${pct(result.s.y1, 0)} 在 1 年后仍存活，3 年后约 ${pct(result.s.y3, 0)}，5 年后约 ${pct(result.s.y5, 0)}。预计中位生存时间：${result.median ? duration(result.median) : "超过 10 年"}。这是基于 TCGA 数据的统计估计，并非诊断，请与您的医生讨论。`
              : `Dari data yang Anda isi, sekitar ${pct(result.s.y1, 0)} pasien dengan kondisi serupa masih hidup setelah 1 tahun, ${pct(result.s.y3, 0)} setelah 3 tahun, dan ${pct(result.s.y5, 0)} setelah 5 tahun. Perkiraan median waktu hidup: ${result.median ? duration(result.median) : "lebih dari 10 tahun"}. Ini perkiraan statistik dari data TCGA, bukan diagnosis. Bicarakan hasilnya dengan dokter Anda.`}
        </Note>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[380px_1fr]">
        {/* form */}
        <Card className="no-print xl:sticky xl:top-20">
          <CardHeader
            title={t.predict.formTitle}
            actions={
              <Button size="sm" variant="ghost" onClick={() => setPatient(DEFAULT)} title={t.common.reset}>
                <ArrowsClockwise size={15} />
              </Button>
            }
          />
          <CardBody className="grid gap-4">
            <Field label={t.predict.label} hint={t.predict.labelHint} htmlFor="lbl">
              <Input id="lbl" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} />
            </Field>
            <Field label={t.predict.age} htmlFor="age">
              <AgeInput value={patient.age} onChange={(v) => set("age", v)} label={t.predict.age} hint={t.predict.ageRange} unit={t.common.years} />
            </Field>
            <Field label={t.predict.sex}>
              <Segmented
                className="grid grid-cols-2"
                value={patient.sex}
                onChange={(v) => set("sex", v)}
                options={[
                  { value: "Female", label: val("Female") },
                  { value: "Male", label: val("Male") },
                ]}
              />
            </Field>
            <Field label={t.predict.stage} htmlFor="stage">
              <Select id="stage" value={patient.tumor_stage_group} onChange={(v) => set("tumor_stage_group", v)} options={STAGES.map((s) => ({ value: s, label: val(s) }))} />
            </Field>
            <Field label={t.predict.cancer} htmlFor="ct">
              <Combobox id="ct" value={patient.cancer_type} onChange={(v) => set("cancer_type", v)} options={cancerOptions} placeholder={t.predict.cancerSearch} />
            </Field>
            <Field label={t.predict.race} htmlFor="race">
              <Select id="race" value={patient.race} onChange={(v) => set("race", v)} options={RACES.map((r) => ({ value: r, label: val(r) }))} />
            </Field>
            <div className="h-px bg-line" />
            <Field label={t.predict.model}>
              <Segmented<ModelKey>
                className="grid grid-cols-3"
                size="sm"
                value={model}
                onChange={setModel}
                options={MODEL_KEYS.map((m) => ({ value: m, label: m === "sst" ? "SST" : t.modelNames[m] }))}
              />
            </Field>
            <Switch checked={compare} onChange={setCompare} label={t.predict.compare} />
            <div>
              <div className="mb-1.5 text-[13px] font-medium text-ink-2">{t.predict.presets}</div>
              <div className="flex flex-wrap gap-1.5">
                {(["low", "mid", "high"] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => setPatient(PRESETS[k])}
                    className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 text-[12px] text-ink-2 transition hover:border-line-strong hover:text-ink"
                  >
                    <span className={cn("size-1.5 rounded-full", k === "low" ? "bg-good" : k === "mid" ? "bg-warn" : "bg-critical")} />
                    {k === "low" ? t.predict.presetLow : k === "mid" ? t.predict.presetMid : t.predict.presetHigh}
                  </button>
                ))}
              </div>
            </div>
          </CardBody>
        </Card>

        {/* results */}
        <div className="grid min-w-0 gap-4">
          <Card className="ticks overflow-hidden">
            <CardBody className="pt-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-[13px] text-ink-3">
                    {t.predict.resultTitle} · {t.modelNames[model]}
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.div key={band} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }} className="mt-1.5">
                      <Badge tone={BAND_TONE[band]} className="px-2 py-1 text-[13px]" icon={<BandIcon size={15} weight="fill" />}>
                        {t.predict.band[band]}
                      </Badge>
                    </motion.div>
                  </AnimatePresence>
                  <div className="mt-2 max-w-sm text-[12px] text-ink-4">{t.predict.bandHint}</div>
                </div>
                <div className="text-right">
                  <div className="text-[13px] text-ink-3">{t.predict.medianPred}</div>
                  <div className="num mt-1 text-[20px] font-semibold">{result.median ? duration(result.median) : `> 10 ${t.common.years}`}</div>
                  <div className="num text-[12px] text-ink-3">{f(t.predict.multiple, { x: num(multiple, 2) })}</div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3">
                {(
                  [
                    ["y1", t.predict.s1],
                    ["y3", t.predict.s3],
                    ["y5", t.predict.s5],
                  ] as const
                ).map(([k, lbl]) => (
                  <div key={k} className="rounded-xl border border-line bg-surface-2/60 px-3 py-3">
                    <div className="text-[12px] text-ink-3">S({lbl})</div>
                    <CountUp
                      value={result.s[k] * 100}
                      format={(v) => `${num(v, 1)}%`}
                      duration={600}
                      className="mt-1 block text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink sm:text-[36px]"
                    />
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3">
                      <motion.div className="h-full rounded-full bg-accent" animate={{ width: `${result.s[k] * 100}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5">
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-ink-3">{f(t.predict.percentile, { p: int(Math.round(result.percentile)) })}</span>
                  <span className="num text-ink-4">P{int(Math.round(result.percentile))}</span>
                </div>
                <div className="relative h-2 rounded-full" style={{ background: "linear-gradient(90deg, var(--good), var(--warn) 50%, var(--critical))", opacity: 0.85 }}>
                  <motion.div
                    className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-surface bg-ink shadow"
                    animate={{ left: `${result.percentile}%` }}
                    transition={{ type: "spring", stiffness: 160, damping: 20 }}
                  />
                </div>
              </div>
              {typeInfo && typeInfo.n < 100 && (
                <Note tone="warn" className="mt-4">
                  {f(t.predict.rareWarn, { n: int(typeInfo.n) })}
                </Note>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t.predict.curveTitle} desc={t.predict.curveDesc} />
            <CardBody>
              <KMChart grid={km.grid} series={series} height={300} valueFormat={(v) => pct(v, 1)} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={t.predict.explainTitle}
              desc={view === "risk" ? t.predict.explainDesc : t.predict.survshapDesc}
              actions={
                <Segmented<"risk" | "time">
                  className="no-print"
                  size="sm"
                  value={view}
                  onChange={setView}
                  options={[
                    { value: "risk", label: t.predict.viewRisk },
                    { value: "time", label: `${t.predict.viewTime} · SurvSHAP(t)` },
                  ]}
                />
              }
            />
            <CardBody>
              {view === "risk" ? (
                <>
                  <Waterfall base={result.exp.base} value={result.exp.value} items={phiSorted.map(([v, phi]) => ({ key: v, label: `${t.vars[v]} = ${valueText(v)}`, phi }))} />
                  <div className="mt-4 grid gap-2 text-[13px]">
                    {up[0] && (
                      <div className="flex items-center gap-2 text-ink-2">
                        <ArrowUp size={14} weight="bold" className="text-critical" />
                        {f(t.predict.pushUp, { v: `${t.vars[up[0][0]]} (${valueText(up[0][0])})` })}
                      </div>
                    )}
                    {down[0] && (
                      <div className="flex items-center gap-2 text-ink-2">
                        <ArrowDown size={14} weight="bold" className="text-[var(--chart-1)]" />
                        {f(t.predict.pushDown, { v: `${t.vars[down[0][0]]} (${valueText(down[0][0])})` })}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <ChartContainer config={varCfg} className="mb-2 aspect-auto h-auto">
                    <ChartLegendInteractive keys={[...VARS]} />
                  </ChartContainer>
                  <ChartContainer config={varCfg} className="aspect-auto h-[250px] w-full">
                    <LineChart data={survRows} margin={{ top: 8, right: 12, left: 0 }}>
                      <CartesianGrid vertical={false} />
                      <XAxis
                        dataKey="t"
                        type="number"
                        domain={[182, 1826]}
                        ticks={[365, 730, 1095, 1461, 1826]}
                        tickFormatter={(d) => `${num(d / 365.25, 0)}`}
                        tickLine={false}
                        label={{ value: t.common.years, position: "insideBottomRight", offset: -2, fontSize: 12 }}
                        height={30}
                      />
                      <YAxis tickLine={false} axisLine={false} width={46} tickFormatter={(v) => num(v, 2)} />
                      <ReferenceLine y={0} stroke="var(--ink-3)" strokeDasharray="4 3" />
                      <ChartTooltip
                        content={
                          <ChartTooltipContent
                            indicator="line"
                            sort
                            labelFormatter={(_, pl) => `${num(Number(pl?.[0]?.payload?.t ?? 0) / 365.25, 1)} ${t.common.years}`}
                            valueFormatter={(v) => (Number(v) > 0 ? "+" : "") + num(Number(v), 3)}
                          />
                        }
                      />
                      {VARS.map((v, i) => (
                        <Line
                          key={v}
                          dataKey={v}
                          stroke={SERIES[i]}
                          strokeWidth={2}
                          dot={false}
                          type="monotone"
                          activeDot={{ r: 3.5, stroke: "var(--surface)", strokeWidth: 2 }}
                          animationDuration={600}
                        />
                      ))}
                    </LineChart>
                  </ChartContainer>
                </>
              )}
            </CardBody>
          </Card>
          <Note>{t.predict.disclaimer}</Note>
        </div>
      </div>

      <Dialog
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title={t.predict.save}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSaveOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button variant="primary" onClick={save}>
              <FloppyDisk size={16} />
              {t.common.save}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            {(["y1", "y3", "y5"] as const).map((k, i) => (
              <div key={k} className="rounded-lg border border-line px-2 py-2">
                <div className="text-[12px] text-ink-3">S({[t.predict.s1, t.predict.s3, t.predict.s5][i]})</div>
                <div className="num text-[15px] font-semibold">{pct(result.s[k], 1)}</div>
              </div>
            ))}
          </div>
          <div className="text-[13px] text-ink-2">
            {p.age} · {val(p.sex)} · {val(p.tumor_stage_group)} · {p.cancer_type} · {val(p.race)} · {t.modelNames[model]}
          </div>
          <Field label={t.predict.label}>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t.predict.labelHint} maxLength={40} />
          </Field>
          <Field label={`${t.predict.noteOptional} (${t.common.optional})`}>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.predict.notePlaceholder} maxLength={400} />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}

const AGE_MIN = 18;
const AGE_MAX = 90;
const clampAge = (n: number) => Math.max(AGE_MIN, Math.min(AGE_MAX, Math.round(n)));

/**
 * Slider + typed number for age. Typing keeps a local draft so partial values
 * ("6" on the way to "65") are not clamped mid-keystroke; the model updates as
 * soon as the draft is a valid age, and the field is clamped on blur / Enter.
 */
function AgeInput({ value, onChange, label, hint, unit }: { value: number; onChange: (v: number) => void; label: string; hint: string; unit: string }) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);
  const parsed = draft === "" ? NaN : Number(draft);
  const invalid = focused && (Number.isNaN(parsed) || parsed < AGE_MIN || parsed > AGE_MAX);
  const commit = () => {
    const n = Number.isNaN(parsed) ? value : clampAge(parsed);
    onChange(n);
    setDraft(String(n));
  };
  const step = (d: number) => {
    const n = clampAge(value + d);
    onChange(n);
    setDraft(String(n));
  };
  const fill = ((value - AGE_MIN) / (AGE_MAX - AGE_MIN)) * 100;
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2">
        <div
          className={cn(
            "flex h-9 items-stretch overflow-hidden rounded-[8px] border bg-surface transition focus-within:ring-4 focus-within:ring-[var(--focus)]",
            invalid ? "border-warn" : "border-line focus-within:border-accent",
          )}
        >
          <button
            type="button"
            onClick={() => step(-1)}
            disabled={value <= AGE_MIN}
            className="grid w-8 place-items-center text-ink-3 hover:bg-surface-2 hover:text-ink disabled:opacity-40"
            aria-label="-1"
          >
            <Minus size={13} weight="bold" />
          </button>
          <input
            id="age"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={draft}
            aria-label={label}
            aria-invalid={invalid}
            onFocus={(e) => {
              setFocused(true);
              e.currentTarget.select();
            }}
            onBlur={() => {
              setFocused(false);
              commit();
            }}
            onChange={(e) => {
              const s = e.target.value.replace(/[^0-9]/g, "").slice(0, 3);
              setDraft(s);
              const n = Number(s);
              if (s !== "" && n >= AGE_MIN && n <= AGE_MAX) onChange(n);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commit();
              } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                step((e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 5 : 1));
              }
            }}
            className="num w-12 border-x border-line bg-transparent text-center text-[15px] font-semibold text-ink outline-none"
          />
          <button
            type="button"
            onClick={() => step(1)}
            disabled={value >= AGE_MAX}
            className="grid w-8 place-items-center text-ink-3 hover:bg-surface-2 hover:text-ink disabled:opacity-40"
            aria-label="+1"
          >
            <Plus size={13} weight="bold" />
          </button>
        </div>
        <span className="text-[12px] text-ink-3">{unit}</span>
        <span className={cn("ml-auto text-[12px]", invalid ? "text-warn" : "text-ink-4")}>{hint}</span>
      </div>
      <input
        type="range"
        min={AGE_MIN}
        max={AGE_MAX}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="slider w-full"
        style={{ ["--fill" as string]: `${fill}%` }}
        aria-label={label}
        tabIndex={-1}
      />
    </div>
  );
}

function Waterfall({ base, value, items }: { base: number; value: number; items: { key: string; label: string; phi: number }[] }) {
  const { num, t } = useI18n();
  // running positions, base first
  let acc = base;
  const steps = items.map((it) => {
    const from = acc;
    acc += it.phi;
    return { ...it, from, to: acc };
  });
  const all = [base, value, ...steps.flatMap((s) => [s.from, s.to])];
  const lo = Math.min(...all) - 0.25;
  const hi = Math.max(...all) + 0.25;
  const x = (v: number) => ((v - lo) / (hi - lo)) * 100;
  return (
    <div className="grid gap-1.5">
      <Row label={t.predict.baseLabel} valueText={num(base, 3)}>
        <div className="absolute inset-y-1 w-[2px] rounded bg-ink-3" style={{ left: `${x(base)}%` }} />
      </Row>
      {steps.map((s, i) => {
        const left = Math.min(s.from, s.to);
        const width = Math.abs(s.to - s.from);
        const pos = s.phi > 0;
        return (
          <Row key={s.key} label={s.label} valueText={`${pos ? "+" : ""}${num(s.phi, 3)}`} tone={pos ? "up" : "down"}>
            <motion.div
              layout
              initial={false}
              animate={{ left: `${x(left)}%`, width: `${Math.max(0.6, (width / (hi - lo)) * 100)}%` }}
              transition={{ type: "spring", stiffness: 160, damping: 22, delay: i * 0.03 }}
              className="absolute inset-y-1 rounded-[4px]"
              style={{ background: pos ? "var(--critical)" : "var(--chart-1)", opacity: 0.88 }}
            />
          </Row>
        );
      })}
      <Row label={t.predict.outLabel} valueText={num(value, 3)} strong>
        <motion.div className="absolute inset-y-1 w-[3px] rounded bg-ink" animate={{ left: `${x(value)}%` }} transition={{ type: "spring", stiffness: 160, damping: 22 }} />
      </Row>
    </div>
  );
}

function Row({ label, valueText, children, tone, strong }: { label: string; valueText: string; children: React.ReactNode; tone?: "up" | "down"; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(0,150px)_1fr_64px] items-center gap-3">
      <div className={cn("truncate text-[12px]", strong ? "font-semibold text-ink" : "text-ink-2")} title={label}>
        {label}
      </div>
      <div className="relative h-6 rounded-md bg-surface-2">{children}</div>
      <div className={cn("num text-right text-[12px]", tone === "up" ? "text-critical" : tone === "down" ? "text-[var(--chart-1)]" : "font-semibold text-ink")}>{valueText}</div>
    </div>
  );
}
