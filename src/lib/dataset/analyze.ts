import { kaplanMeier, logRank, medianFollowUp, medianSurvival, stepAt, atRiskAt, type KM } from "@/lib/survival/km";
import { concordance, fitCox, type CoxResult } from "@/lib/survival/cox";
import { MODEL_KEYS, logRisk, survivalAt, type Patient } from "@/lib/models/engine";
import type { ModelKey } from "@/data/research";
import { normCancer, normRace, normSex, normStage, toNumber, unitToDays, type Mapping, type Row, type TimeUnit } from "./mapping";

export type Rec = {
  i: number;
  time: number; // days
  event: 0 | 1;
  age: number | null;
  sex: string | null;
  stage: string | null;
  cancer: string | null;
  race: string;
  group: string | null;
};

export type QC = { read: number; missing: number; nonPositive: number; used: number };

export function prepare(rows: Row[], mapping: Mapping, unit: TimeUnit, deathValues: string[]): { recs: Rec[]; qc: QC } {
  const qc: QC = { read: rows.length, missing: 0, nonPositive: 0, used: 0 };
  const recs: Rec[] = [];
  const deaths = new Set(deathValues.map((v) => v.trim().toLowerCase()));
  rows.forEach((r, i) => {
    const tRaw = mapping.time ? toNumber(r[mapping.time]) : null;
    const eRaw = mapping.event ? r[mapping.event] : null;
    if (tRaw === null || eRaw === null || eRaw === undefined || String(eRaw).trim() === "") {
      qc.missing++;
      return;
    }
    const time = tRaw * unitToDays[unit];
    if (!(time > 0)) {
      qc.nonPositive++;
      return;
    }
    const age = mapping.age ? toNumber(r[mapping.age]) : null;
    recs.push({
      i,
      time,
      event: deaths.has(String(eRaw).trim().toLowerCase()) ? 1 : 0,
      age: age !== null && age > 0 && age < 120 ? age : null,
      sex: mapping.sex ? normSex(r[mapping.sex]) : null,
      stage: mapping.stage ? normStage(r[mapping.stage]) : null,
      cancer: mapping.cancer ? normCancer(r[mapping.cancer]) : null,
      race: mapping.race ? normRace(r[mapping.race]) : "Unknown",
      group: mapping.group ? (r[mapping.group] === null || r[mapping.group] === undefined || String(r[mapping.group]).trim() === "" ? null : String(r[mapping.group]).trim()) : null,
    });
  });
  qc.used = recs.length;
  return { recs, qc };
}

export function gridFor(recs: Rec[]) {
  const maxT = Math.min(3652, Math.max(...recs.map((r) => r.time)));
  const step = 30.4375;
  const g: number[] = [];
  for (let d = 0; d <= maxT + 1; d += step) g.push(Math.round(d * 100) / 100);
  return g;
}

export type CurveOut = { s: number[]; lo: number[]; hi: number[]; until: number; n: number; events: number; median: number | null; atRisk: number[]; s1: number | null; s3: number | null; s5: number | null };
export const YEAR_TICKS = [0, 365, 730, 1095, 1461, 1826, 2191, 2557, 2922, 3287, 3652];

export function curveOn(grid: number[], times: number[], events: number[]): CurveOut {
  const k: KM = kaplanMeier(times, events);
  const sorted = [...times].sort((a, b) => a - b);
  const until = sorted.length > 5 ? sorted[sorted.length - 5] : sorted[sorted.length - 1] ?? 0;
  const at = (y: number) => (until >= y * 365.25 ? stepAt(k, y * 365.25) : null);
  return {
    s: grid.map((d) => stepAt(k, d)),
    lo: grid.map((d) => stepAt(k, d, "lo")),
    hi: grid.map((d) => stepAt(k, d, "hi")),
    until,
    n: times.length,
    events: k.events,
    median: medianSurvival(k),
    atRisk: YEAR_TICKS.map((d) => atRiskAt(times, d)),
    s1: at(1),
    s3: at(3),
    s5: at(5),
  };
}

export function summarize(recs: Rec[]) {
  const grid = gridFor(recs);
  const T = recs.map((r) => r.time);
  const E = recs.map((r) => r.event);
  return { grid, overall: curveOn(grid, T, E), followUp: medianFollowUp(T, E), events: E.reduce<number>((a, b) => a + b, 0) };
}

export function groupCurves(recs: Rec[], grid: number[], key: "group" | "stage" | "cancer" | "sex", otherLabel: string) {
  const counts = new Map<string, number>();
  recs.forEach((r) => r[key] && counts.set(r[key]!, (counts.get(r[key]!) ?? 0) + 1));
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const keep = new Set(top.slice(0, 7).map(([k]) => k));
  const labelOf = (v: string | null) => (v === null ? null : keep.has(v) ? v : otherLabel);
  const used = recs.filter((r) => labelOf(r[key]) !== null);
  const labels = used.map((r) => labelOf(r[key])!);
  const STAGE_ORDER = ["Stage 0", "Stage I", "Stage II", "Stage III", "Stage IV", "Unknown"];
  const isStage = key === "stage" || labels.every((l) => STAGE_ORDER.includes(l) || l === otherLabel);
  const levels = Array.from(new Set(labels)).sort((a, b) =>
    a === otherLabel ? 1 : b === otherLabel ? -1 : isStage ? STAGE_ORDER.indexOf(a) - STAGE_ORDER.indexOf(b) : (counts.get(b) ?? 0) - (counts.get(a) ?? 0),
  );
  const curves = levels.map((lv) => {
    const sub = used.filter((_, i) => labels[i] === lv);
    return { level: lv, ...curveOn(grid, sub.map((r) => r.time), sub.map((r) => r.event)) };
  });
  const lr = levels.length > 1 ? logRank(used.map((r) => r.time), used.map((r) => r.event), labels) : null;
  return { curves, logrank: lr };
}

export type CovKey = "age" | "sex" | "stage" | "cancer" | "race" | "group";

export function availableCovariates(recs: Rec[], mapping: Mapping): CovKey[] {
  const out: CovKey[] = [];
  if (mapping.age && recs.some((r) => r.age !== null)) out.push("age");
  if (mapping.sex && new Set(recs.map((r) => r.sex).filter(Boolean)).size > 1) out.push("sex");
  if (mapping.stage && new Set(recs.map((r) => r.stage)).size > 1) out.push("stage");
  if (mapping.cancer && new Set(recs.map((r) => r.cancer).filter(Boolean)).size > 1) out.push("cancer");
  if (mapping.race && new Set(recs.map((r) => r.race)).size > 1) out.push("race");
  const groupIsClinical = !!mapping.group && [mapping.age, mapping.sex, mapping.stage, mapping.cancer, mapping.race].includes(mapping.group);
  if (mapping.group && !groupIsClinical && new Set(recs.map((r) => r.group).filter(Boolean)).size > 1 && new Set(recs.map((r) => r.group)).size <= 30) out.push("group");
  return out;
}

/** Build a design matrix from the chosen covariates and fit Cox PH. Rare levels (< 10) are pooled. */
export function coxOnDataset(recs: Rec[], covs: CovKey[], otherLabel: string): (CoxResult & { reference: Record<string, string> }) | null {
  if (!covs.length) return null;
  let use = recs;
  if (covs.includes("age")) use = use.filter((r) => r.age !== null);
  if (covs.includes("sex")) use = use.filter((r) => r.sex !== null);
  if (covs.includes("cancer")) use = use.filter((r) => r.cancer !== null);
  if (covs.includes("group")) use = use.filter((r) => r.group !== null);
  if (use.length < 20) return null;
  const names: string[] = [];
  const cols: number[][] = [];
  const reference: Record<string, string> = {};
  if (covs.includes("age")) {
    names.push("age (per 10 y)");
    cols.push(use.map((r) => (r.age as number) / 10));
  }
  const cat = (key: CovKey, get: (r: Rec) => string, preferredRef?: string) => {
    const counts = new Map<string, number>();
    use.forEach((r) => counts.set(get(r), (counts.get(get(r)) ?? 0) + 1));
    const lv = (v: string) => ((counts.get(v) ?? 0) < 10 ? otherLabel : v);
    const levels = Array.from(new Set(use.map((r) => lv(get(r)))));
    if (levels.length < 2) return;
    const byCount = levels.sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0));
    const ref = preferredRef && levels.includes(preferredRef) ? preferredRef : byCount[0];
    reference[key] = ref;
    for (const l of levels) {
      if (l === ref) continue;
      names.push(`${key}:${l}`);
      cols.push(use.map((r) => (lv(get(r)) === l ? 1 : 0)));
    }
  };
  if (covs.includes("sex")) cat("sex", (r) => r.sex!, "Female");
  if (covs.includes("stage")) cat("stage", (r) => r.stage!, "Stage I");
  if (covs.includes("cancer")) cat("cancer", (r) => r.cancer!);
  if (covs.includes("race")) cat("race", (r) => r.race, "White");
  if (covs.includes("group")) cat("group", (r) => r.group!);
  if (!names.length) return null;
  const X = use.map((_, i) => cols.map((c) => c[i]));
  try {
    const res = fitCox(X, use.map((r) => r.time), use.map((r) => r.event), names, 0.01);
    if (!res.beta.every(Number.isFinite)) return null;
    return { ...res, reference };
  } catch {
    return null;
  }
}

export type Validation = {
  n: number;
  events: number;
  cindex: Record<ModelKey, number>;
  risk: Record<ModelKey, number[]>;
  scored: (Rec & { patient: Patient })[];
  calibration: Record<ModelKey, { h: number; predicted: number; observed: number | null }[]>;
  tertiles: Record<ModelKey, { label: "low" | "mid" | "high"; curve: CurveOut }[]>;
};

export function validate(recs: Rec[], grid: number[]): Validation | null {
  const scored = recs
    .filter((r) => r.age !== null && r.sex !== null && r.cancer !== null && r.stage !== null)
    .map((r) => ({ ...r, patient: { age: Math.min(90, Math.max(10, r.age as number)), sex: r.sex!, tumor_stage_group: r.stage!, cancer_type: r.cancer!, race: r.race } as Patient }));
  if (scored.length < 20) return null;
  const T = scored.map((r) => r.time);
  const E = scored.map((r) => r.event);
  const risk = Object.fromEntries(MODEL_KEYS.map((m) => [m, scored.map((r) => logRisk(m, r.patient))])) as Record<ModelKey, number[]>;
  const cindex = Object.fromEntries(MODEL_KEYS.map((m) => [m, concordance(T, risk[m], E)])) as Record<ModelKey, number>;
  const km = kaplanMeier(T, E);
  const sorted = [...T].sort((a, b) => a - b);
  const until = sorted[Math.max(0, sorted.length - 5)];
  const calibration = Object.fromEntries(
    MODEL_KEYS.map((m) => [
      m,
      [365, 1095, 1826].map((h) => ({
        h,
        predicted: risk[m].reduce((s, r) => s + survivalAt(m, r, h), 0) / risk[m].length,
        observed: until >= h ? stepAt(km, h) : null,
      })),
    ]),
  ) as Validation["calibration"];
  const tertiles = Object.fromEntries(
    MODEL_KEYS.map((m) => {
      const q = [...risk[m]].sort((a, b) => a - b);
      const c1 = q[Math.floor(q.length / 3)];
      const c2 = q[Math.floor((2 * q.length) / 3)];
      const lab = risk[m].map((r) => (r < c1 ? 0 : r < c2 ? 1 : 2));
      return [
        m,
        (["low", "mid", "high"] as const).map((label, gi) => {
          const idx = lab.map((l, i) => (l === gi ? i : -1)).filter((i) => i >= 0);
          return { label, curve: curveOn(grid, idx.map((i) => T[i]), idx.map((i) => E[i])) };
        }),
      ];
    }),
  ) as Validation["tertiles"];
  return { n: scored.length, events: E.reduce<number>((a, b) => a + b, 0), cindex, risk, scored, calibration, tertiles };
}
