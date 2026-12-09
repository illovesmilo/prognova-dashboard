import { invert, solve, twoSidedP } from "./stats";

export type CoxResult = {
  names: string[];
  beta: number[];
  se: number[];
  hr: number[];
  lo: number[];
  hi: number[];
  p: number[];
  loglik: number;
  iterations: number;
  converged: boolean;
  concordance: number;
  n: number;
  events: number;
};

/**
 * Cox proportional hazards by Newton-Raphson on the Breslow partial likelihood,
 * with a small ridge penalty (as lifelines' `penalizer`) and internal standardisation.
 */
export function fitCox(X: number[][], time: number[], event: number[], names: string[], penalizer = 0.01): CoxResult {
  const n = X.length;
  const p = names.length;
  const mu = new Array(p).fill(0);
  const sdv = new Array(p).fill(1);
  for (let j = 0; j < p; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += X[i][j];
    mu[j] = s / n;
    let v = 0;
    for (let i = 0; i < n; i++) v += (X[i][j] - mu[j]) ** 2;
    sdv[j] = Math.sqrt(v / n) || 1;
  }
  const Z = X.map((r) => r.map((v, j) => (v - mu[j]) / sdv[j]));
  const order = time.map((_, i) => i).sort((a, b) => time[b] - time[a]); // descending

  let beta = new Array(p).fill(0);
  let ll = -Infinity;
  let it = 0;
  let converged = false;
  let H: number[][] = [];

  const evaluate = (b: number[]) => {
    const g = new Array(p).fill(0);
    const h = Array.from({ length: p }, () => new Array(p).fill(0));
    let loglik = 0;
    let S0 = 0;
    const S1 = new Array(p).fill(0);
    const S2 = Array.from({ length: p }, () => new Array(p).fill(0));
    let i = 0;
    while (i < n) {
      const tt = time[order[i]];
      const evIdx: number[] = [];
      while (i < n && time[order[i]] === tt) {
        const r = order[i];
        const z = Z[r];
        let lp = 0;
        for (let j = 0; j < p; j++) lp += z[j] * b[j];
        const w = Math.exp(Math.min(lp, 50));
        S0 += w;
        for (let j = 0; j < p; j++) {
          S1[j] += w * z[j];
          for (let k = j; k < p; k++) S2[j][k] += w * z[j] * z[k];
        }
        if (event[r]) evIdx.push(r);
        i++;
      }
      for (const r of evIdx) {
        const z = Z[r];
        let lp = 0;
        for (let j = 0; j < p; j++) lp += z[j] * b[j];
        loglik += lp - Math.log(S0);
        for (let j = 0; j < p; j++) {
          g[j] += z[j] - S1[j] / S0;
          for (let k = j; k < p; k++) h[j][k] += S2[j][k] / S0 - (S1[j] * S1[k]) / (S0 * S0);
        }
      }
    }
    for (let j = 0; j < p; j++) for (let k = 0; k < j; k++) h[j][k] = h[k][j];
    // ridge: -0.5 * pen * ||b||^2
    for (let j = 0; j < p; j++) {
      loglik -= 0.5 * penalizer * b[j] * b[j];
      g[j] -= penalizer * b[j];
      h[j][j] += penalizer;
    }
    return { loglik, g, h };
  };

  let cur = evaluate(beta);
  ll = cur.loglik;
  for (it = 1; it <= 50; it++) {
    const step = solve(cur.h, cur.g);
    if (!step) break;
    let scale = 1;
    let next = beta.map((v, j) => v + step[j]);
    let cand = evaluate(next);
    while (cand.loglik < ll - 1e-9 && scale > 1e-4) {
      scale /= 2;
      next = beta.map((v, j) => v + scale * step[j]);
      cand = evaluate(next);
    }
    const delta = Math.abs(cand.loglik - ll);
    beta = next;
    cur = cand;
    ll = cand.loglik;
    if (delta < 1e-9) {
      converged = true;
      break;
    }
  }
  H = cur.h;
  const cov = invert(H) ?? H.map((r) => r.map(() => NaN));
  const bOrig = beta.map((b, j) => b / sdv[j]);
  const seOrig = beta.map((_, j) => Math.sqrt(Math.max(cov[j][j], 0)) / sdv[j]);
  const risk = X.map((r) => r.reduce((s, v, j) => s + v * bOrig[j], 0));
  return {
    names,
    beta: bOrig,
    se: seOrig,
    hr: bOrig.map(Math.exp),
    lo: bOrig.map((b, j) => Math.exp(b - 1.959964 * seOrig[j])),
    hi: bOrig.map((b, j) => Math.exp(b + 1.959964 * seOrig[j])),
    p: bOrig.map((b, j) => twoSidedP(b / seOrig[j])),
    loglik: ll,
    iterations: it,
    converged,
    concordance: concordance(time, risk, event),
    n,
    events: event.reduce((a, b) => a + b, 0),
  };
}

/**
 * Harrell's C-index with a Fenwick tree, O(n log n).
 * A pair is comparable when the shorter time is an event; higher risk should die first.
 */
export function concordance(time: number[], risk: number[], event: number[]): number {
  const n = time.length;
  if (n < 2) return NaN;
  const sortedRisk = Array.from(new Set(risk)).sort((a, b) => a - b);
  const rank = new Map(sortedRisk.map((v, i) => [v, i + 1]));
  const m = sortedRisk.length;
  const tree = new Float64Array(m + 1);
  const add = (i: number) => {
    for (; i <= m; i += i & -i) tree[i] += 1;
  };
  const sum = (i: number) => {
    let s = 0;
    for (; i > 0; i -= i & -i) s += tree[i];
    return s;
  };
  const order = time.map((_, i) => i).sort((a, b) => time[b] - time[a]);
  let conc = 0;
  let ties = 0;
  let total = 0;
  let inserted = 0;
  let i = 0;
  while (i < n) {
    const tt = time[order[i]];
    const group: number[] = [];
    while (i < n && time[order[i]] === tt) group.push(order[i++]);
    for (const r of group) {
      if (!event[r] || inserted === 0) continue;
      const rk = rank.get(risk[r])!;
      const below = sum(rk - 1);
      const equal = sum(rk) - below;
      conc += below;
      ties += equal;
      total += inserted;
    }
    for (const r of group) {
      add(rank.get(risk[r])!);
      inserted++;
    }
  }
  return total ? (conc + 0.5 * ties) / total : NaN;
}
