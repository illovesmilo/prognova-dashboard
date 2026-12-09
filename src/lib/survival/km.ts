import { chi2Sf, invert } from "./stats";

export type KM = {
  t: number[]; // event/censor times, starting with 0
  s: number[];
  lo: number[];
  hi: number[];
  n: number;
  events: number;
};

/** Kaplan-Meier estimator with exponential Greenwood (log-log) 95% intervals, as in lifelines. */
export function kaplanMeier(times: number[], events: number[]): KM {
  const idx = times.map((_, i) => i).sort((a, b) => times[a] - times[b]);
  const t: number[] = [0];
  const s: number[] = [1];
  const lo: number[] = [1];
  const hi: number[] = [1];
  let atRisk = times.length;
  let surv = 1;
  let gw = 0;
  let i = 0;
  let nEvents = 0;
  while (i < idx.length) {
    const tt = times[idx[i]];
    let d = 0;
    let c = 0;
    while (i < idx.length && times[idx[i]] === tt) {
      if (events[idx[i]]) d++;
      else c++;
      i++;
    }
    if (d > 0) {
      surv *= 1 - d / atRisk;
      if (atRisk - d > 0) gw += d / (atRisk * (atRisk - d));
      nEvents += d;
      let l = surv;
      let h = surv;
      if (surv > 0 && surv < 1) {
        const se = Math.sqrt(gw) / Math.abs(Math.log(surv));
        l = Math.pow(surv, Math.exp(1.959964 * se));
        h = Math.pow(surv, Math.exp(-1.959964 * se));
      }
      t.push(tt);
      s.push(surv);
      lo.push(l);
      hi.push(h);
    }
    atRisk -= d + c;
  }
  return { t, s, lo, hi, n: times.length, events: nEvents };
}

export function stepAt(km: KM, x: number, key: "s" | "lo" | "hi" = "s"): number {
  let lo = 0;
  let hi = km.t.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (km.t[mid] <= x) lo = mid;
    else hi = mid - 1;
  }
  return km[key][lo];
}

export function medianSurvival(km: KM): number | null {
  for (let i = 0; i < km.s.length; i++) if (km.s[i] <= 0.5) return km.t[i];
  return null;
}

export function atRiskAt(times: number[], x: number) {
  let n = 0;
  for (const t of times) if (t >= x) n++;
  return n;
}

/** Median follow-up with the reverse Kaplan-Meier method (censoring treated as the event). */
export function medianFollowUp(times: number[], events: number[]) {
  return medianSurvival(kaplanMeier(times, events.map((e) => (e ? 0 : 1))));
}

/** Multivariate log-rank test across k groups. */
export function logRank(times: number[], events: number[], groups: string[]) {
  const levels = Array.from(new Set(groups));
  const k = levels.length;
  if (k < 2) return null;
  const gi = groups.map((g) => levels.indexOf(g));
  const order = times.map((_, i) => i).sort((a, b) => times[a] - times[b]);
  const nRisk = new Array(k).fill(0);
  gi.forEach((g) => nRisk[g]++);
  const O = new Array(k).fill(0);
  const E = new Array(k).fill(0);
  const V = Array.from({ length: k }, () => new Array(k).fill(0));
  let i = 0;
  while (i < order.length) {
    const tt = times[order[i]];
    const d = new Array(k).fill(0);
    const leave = new Array(k).fill(0);
    while (i < order.length && times[order[i]] === tt) {
      const g = gi[order[i]];
      if (events[order[i]]) d[g]++;
      leave[g]++;
      i++;
    }
    const D = d.reduce((a, b) => a + b, 0);
    const N = nRisk.reduce((a, b) => a + b, 0);
    if (D > 0 && N > 1) {
      for (let a = 0; a < k; a++) {
        O[a] += d[a];
        E[a] += (D * nRisk[a]) / N;
        for (let b = 0; b < k; b++) {
          const f = (D * (N - D)) / (N - 1);
          V[a][b] += f * (nRisk[a] / N) * ((a === b ? 1 : 0) - nRisk[b] / N);
        }
      }
    }
    for (let a = 0; a < k; a++) nRisk[a] -= leave[a];
  }
  const m = k - 1;
  const Vr = V.slice(0, m).map((r) => r.slice(0, m));
  const inv = invert(Vr);
  if (!inv) return null;
  const diff = O.slice(0, m).map((o, a) => o - E[a]);
  let stat = 0;
  for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) stat += diff[a] * inv[a][b] * diff[b];
  return { stat, df: m, p: chi2Sf(stat, m), levels, observed: O, expected: E };
}
