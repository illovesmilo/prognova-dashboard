import modelsJson from "@/data/models.json";
import type { ModelKey } from "@/data/research";

/** In-browser inference for the three survival models exported from the notebook pipeline. */

export type Patient = {
  age: number;
  sex: string; // Female | Male
  tumor_stage_group: string; // Stage 0 | Stage I | ... | Unknown
  cancer_type: string; // TCGA code
  race: string;
};

type BN = { mean: number[]; var: number[]; gamma: number[]; beta: number[]; eps: number };
type Layer = { W: number[][]; b: number[]; bn?: BN };
type ModelsFile = {
  features: string[];
  levels: Record<string, string[]>;
  ageMean: number;
  ageSd: number;
  grid: number[];
  cox: { mean: number[]; beta: number[]; H0: number[]; penalizer: number };
  sst: { w: number[][][]; b: number[][]; leaf: number[][]; temperature: number; depth: number; H0: number[]; shift: number; config: Record<string, number> };
  deepsurv: { layers: Layer[]; H0: number[]; shift: number; config: Record<string, unknown> };
  background: Patient[];
  replica: Record<ModelKey, { testC: number; trainC: number; ibs: number }>;
  distribution: Record<ModelKey, { risk: number[]; s5: number[]; s5Hist: number[] }>;
  check: { patients: Patient[]; risk: Record<ModelKey, number[]> };
};

export const M = modelsJson as unknown as ModelsFile;
export const GRID = M.grid; // days, 15-day steps up to 10 years
export const LEVELS = M.levels;
export const VARS = ["age", "sex", "tumor_stage_group", "cancer_type", "race"] as const;
export type VarKey = (typeof VARS)[number];

const featureIndex = new Map(M.features.map((f, i) => [f, i]));
type Sparse = { idx: number[]; val: number[] };

export function encode(p: Patient): Sparse {
  const idx = [0];
  const val = [(p.age - M.ageMean) / M.ageSd];
  for (const c of ["sex", "tumor_stage_group", "cancer_type", "race"] as const) {
    const k = featureIndex.get(`${c}_${p[c]}`);
    if (k !== undefined) {
      idx.push(k);
      val.push(1);
    }
  }
  return { idx, val };
}

// ---------------------------------------------------------------- Cox PH (Model B)
const coxOffset = M.cox.beta.reduce((s, b, j) => s + b * M.cox.mean[j], 0);
function coxRisk(x: Sparse) {
  let s = -coxOffset;
  for (let k = 0; k < x.idx.length; k++) s += M.cox.beta[x.idx[k]] * x.val[k];
  return s;
}

// ---------------------------------------------------------------- Soft Survival Trees
const depth = M.sst.depth;
const nLeaves = 2 ** depth;
const paths: { nodes: number[]; right: boolean[] }[] = [];
for (let leaf = 0; leaf < nLeaves; leaf++) {
  let node = 0;
  const nodes: number[] = [];
  const right: boolean[] = [];
  for (let level = 0; level < depth; level++) {
    const r = ((leaf >> (depth - 1 - level)) & 1) === 1;
    nodes.push(node);
    right.push(r);
    node = r ? 2 * node + 2 : 2 * node + 1;
  }
  paths.push({ nodes, right });
}
function sstRisk(x: Sparse) {
  const { w, b, leaf, temperature } = M.sst;
  let total = 0;
  const gates = new Array(nLeaves - 1);
  for (let t = 0; t < w.length; t++) {
    for (let n = 0; n < nLeaves - 1; n++) {
      let z = b[t][n];
      const wn = w[t][n];
      for (let k = 0; k < x.idx.length; k++) z += wn[x.idx[k]] * x.val[k];
      gates[n] = 1 / (1 + Math.exp(-z / temperature));
    }
    let out = 0;
    for (let l = 0; l < nLeaves; l++) {
      let pr = 1;
      const pth = paths[l];
      for (let d = 0; d < depth; d++) pr *= pth.right[d] ? gates[pth.nodes[d]] : 1 - gates[pth.nodes[d]];
      out += pr * leaf[t][l];
    }
    total += out;
  }
  return total / w.length;
}

// ---------------------------------------------------------------- DeepSurv (Linear -> ReLU -> BatchNorm, eval mode)
function dsRisk(x: Sparse) {
  const L = M.deepsurv.layers;
  // first layer is sparse
  let h = L[0].b.map((bi, o) => {
    let s = bi;
    const row = L[0].W[o];
    for (let k = 0; k < x.idx.length; k++) s += row[x.idx[k]] * x.val[k];
    return s;
  });
  const act = (v: number[], bn?: BN) =>
    v.map((z, i) => {
      const r = Math.max(0, z);
      return bn ? ((r - bn.mean[i]) / Math.sqrt(bn.var[i] + bn.eps)) * bn.gamma[i] + bn.beta[i] : r;
    });
  h = act(h, L[0].bn);
  for (let li = 1; li < L.length; li++) {
    const layer = L[li];
    const z = layer.b.map((bi, o) => {
      let s = bi;
      const row = layer.W[o];
      for (let k = 0; k < h.length; k++) s += row[k] * h[k];
      return s;
    });
    h = li === L.length - 1 ? z : act(z, layer.bn);
  }
  return h[0];
}

export const MODEL_KEYS: ModelKey[] = ["cox", "sst", "deepsurv"];

export function logRisk(model: ModelKey, p: Patient): number {
  const x = encode(p);
  return model === "cox" ? coxRisk(x) : model === "sst" ? sstRisk(x) : dsRisk(x);
}

function H0(model: ModelKey) {
  return M[model].H0;
}
function shift(model: ModelKey) {
  return model === "cox" ? 0 : M[model].shift;
}

/** Survival curve S(t) on GRID for a given log-risk. */
export function survivalFromRisk(model: ModelKey, risk: number): number[] {
  const m = Math.exp(risk - shift(model));
  return H0(model).map((h) => Math.max(1e-8, Math.exp(-h * m)));
}

export function survivalAt(model: ModelKey, risk: number, days: number): number {
  const h0 = H0(model);
  const g = GRID;
  let i = Math.min(g.length - 1, Math.max(0, Math.floor(days / 15)));
  while (i > 0 && g[i] > days) i--;
  return Math.exp(-h0[i] * Math.exp(risk - shift(model)));
}

export function medianFromCurve(curve: number[]): number | null {
  for (let i = 0; i < curve.length; i++) if (curve[i] <= 0.5) return GRID[i];
  return null;
}

/** Percentile of a log-risk among the held-out test patients (0-100). */
export function riskPercentile(model: ModelKey, risk: number) {
  const q = M.distribution[model].risk;
  if (risk <= q[0]) return 0;
  if (risk >= q[100]) return 100;
  for (let i = 1; i <= 100; i++) {
    if (risk <= q[i]) {
      const f = (risk - q[i - 1]) / (q[i] - q[i - 1] || 1);
      return i - 1 + f;
    }
  }
  return 100;
}

// ---------------------------------------------------------------- grouped (interventional) Shapley values
const FACT = [1, 1, 2, 6, 24, 120];
const coalitions: number[] = Array.from({ length: 32 }, (_, i) => i);

function coalitionPatients(p: Patient, mask: number): Patient[] {
  return M.background.map((bg) => {
    const out = { ...bg } as Patient;
    VARS.forEach((v, i) => {
      if (mask & (1 << i)) (out as Record<string, unknown>)[v] = p[v];
    });
    return out;
  });
}

function shapley<T extends number | number[]>(value: Map<number, T>, combine: (a: T, b: T, w: number) => T, zero: () => T) {
  return VARS.map((_, g) => {
    let phi = zero();
    for (const S of coalitions) {
      if (S & (1 << g)) continue;
      const size = popcount(S);
      const w = (FACT[size] * FACT[VARS.length - size - 1]) / FACT[VARS.length];
      phi = combine(phi, sub(value.get(S | (1 << g))!, value.get(S)!) as T, w);
    }
    return phi;
  });
}
function popcount(x: number) {
  let c = 0;
  while (x) {
    c += x & 1;
    x >>= 1;
  }
  return c;
}
function sub<T extends number | number[]>(a: T, b: T): T {
  if (typeof a === "number") return (a - (b as number)) as T;
  return (a as number[]).map((v, i) => v - (b as number[])[i]) as T;
}

export type LocalExplanation = {
  base: number; // E[f(X)] over the background
  value: number; // f(x)
  phi: Record<VarKey, number>;
};

/** Exact Shapley values of the 5 clinical variables on the log-risk scale. */
export function explainRisk(model: ModelKey, p: Patient): LocalExplanation {
  const value = new Map<number, number>();
  for (const S of coalitions) {
    const pats = coalitionPatients(p, S);
    value.set(S, pats.reduce((s, q) => s + logRisk(model, q), 0) / pats.length);
  }
  const phi = shapley<number>(value, (a, b, w) => a + w * b, () => 0);
  return {
    base: value.get(0)!,
    value: value.get(31)!,
    phi: Object.fromEntries(VARS.map((v, i) => [v, phi[i]])) as Record<VarKey, number>,
  };
}

/** SurvSHAP(t): Shapley values of the 5 variables on S(t) at the given horizons (days). */
export function explainSurvival(model: ModelKey, p: Patient, horizons: number[]) {
  const value = new Map<number, number[]>();
  for (const S of coalitions) {
    const pats = coalitionPatients(p, S);
    const acc = new Array(horizons.length).fill(0);
    for (const q of pats) {
      const r = logRisk(model, q);
      horizons.forEach((h, i) => (acc[i] += survivalAt(model, r, h)));
    }
    value.set(S, acc.map((v) => v / pats.length));
  }
  const phi = shapley<number[]>(
    value,
    (a, b, w) => a.map((v, i) => v + w * b[i]),
    () => new Array(horizons.length).fill(0),
  );
  return { horizons, base: value.get(0)!, value: value.get(31)!, phi: Object.fromEntries(VARS.map((v, i) => [v, phi[i]])) as Record<VarKey, number[]> };
}

export function riskBand(s5: number): "low" | "moderate" | "high" | "veryHigh" {
  if (s5 >= 0.75) return "low";
  if (s5 >= 0.5) return "moderate";
  if (s5 >= 0.25) return "high";
  return "veryHigh";
}
