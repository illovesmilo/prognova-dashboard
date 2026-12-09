"""Export every number the PROGNOVA dashboard needs, computed from the notebook's own split.

Usage:  python scripts/export_data.py <TCGA-CDR-SupplementalTableS1.xlsx> <out_dir, e.g. src/data>
Replays the notebook pipeline (Sections 1-7) on the raw TCGA-CDR file so the dashboard can run
Cox PH (Model B), Soft Survival Trees and DeepSurv in the browser. Needs torch, lifelines,
pandas, scikit-learn and openpyxl. SST training takes ~20 minutes on a CPU.
"""
import sys, os, json, copy, random, time
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from lifelines import KaplanMeierFitter, CoxPHFitter, AalenJohansenFitter
from lifelines.statistics import multivariate_logrank_test, logrank_test
from lifelines.utils import concordance_index

RES, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
RANDOM_STATE = 42
YEAR = 365.25
t0_all = time.time()


def r(x, d=4):
    if x is None:
        return None
    if isinstance(x, (float, np.floating)):
        if not np.isfinite(x):
            return None
        return round(float(x), d)
    return x


def dump(name, obj):
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {name}: {os.path.getsize(os.path.join(OUT, name)) / 1024:.1f} KB")


# ---------------------------------------------------------------- notebook Sections 1, 2 and 4, replayed on the raw TCGA-CDR file
import re
from io import StringIO
from sklearn.model_selection import train_test_split

raw = pd.read_excel(RES, sheet_name="TCGA-CDR")  # RES = path to TCGA-CDR-SupplementalTableS1.xlsx
if raw.columns[0].startswith("Unnamed"):
    raw = raw.drop(columns=[raw.columns[0]])
assert raw.shape == (11160, 33), raw.shape
NA_LIKE = {"[not available]", "[not applicable]", "[unknown]", "[discrepancy]", "[not evaluated]", "nan", "",
           "i/ii nos", "stage x"}
IN_SITU = {"is", "stage is", "tis", "stage tis", "stage 0is", "0is"}
ROMAN = {"i": "Stage I", "ii": "Stage II", "iii": "Stage III", "iv": "Stage IV"}


def simplify_stage(v):
    if pd.isna(v):
        return "Unknown"
    s = str(v).strip().lower()
    if s in NA_LIKE:
        return "Unknown"
    if s in IN_SITU:
        return "Stage 0"
    if "stage 0" in s or s == "0":
        return "Stage 0"
    m = re.search(r"stage\s*(iv|iii|ii|i)(?![a-z0-9])", s)
    if m:
        return ROMAN[m.group(1)]
    m = re.search(r"stage\s*(iv|iii|ii|i)", s)
    if m:
        return ROMAN[m.group(1)]
    m2 = re.match(r"^(iv|iii|ii|i)[abc0-9]*$", s)
    if m2:
        return ROMAN[m2.group(1)]
    return "Unknown"


def combine_stage(row):
    a = simplify_stage(row["ajcc_pathologic_tumor_stage"])
    return a if a != "Unknown" else simplify_stage(row["clinical_stage"])


raw["tumor_stage_group"] = raw.apply(combine_stage, axis=1)
excl = ((raw["Redaction"].astype(str).str.strip().str.lower() == "redacted") | raw["OS.time"].isna()
        | raw["OS"].isna() | (raw["OS.time"] < 0) | (raw["OS.time"] == 0))
qc = raw.loc[~excl].copy()
analytic = pd.DataFrame({
    "patient_id": qc["bcr_patient_barcode"], "survival_time": qc["OS.time"], "event": qc["OS"].astype(int),
    "age": qc["age_at_initial_pathologic_diagnosis"], "sex": qc["gender"].str.title(),
    "tumor_stage_group": qc["tumor_stage_group"], "cancer_type": qc["type"], "race": qc["race"],
    "histological_type": qc["histological_type"], "dss": qc["DSS"], "dss_time": qc["DSS.time"],
    "pfi": qc["PFI"], "pfi_time": qc["PFI.time"], "cause_of_death": qc["cause_of_death"],
    "new_tumor_event_type": qc["new_tumor_event_type"]})
df = pd.read_csv(StringIO(analytic.to_csv(index=False)))  # notebook round-trips through CSV
MISSING_TOKENS = ["[Not Available]", "[Not Applicable]", "[Unknown]", "[Discrepancy]", "[Not Evaluated]", "[Completed]"]
RACE_LABELS = {"WHITE": "White", "BLACK OR AFRICAN AMERICAN": "Black or African American", "ASIAN": "Asian",
               "AMERICAN INDIAN OR ALASKA NATIVE": "American Indian or Alaska Native",
               "NATIVE HAWAIIAN OR OTHER PACIFIC ISLANDER": "Native Hawaiian or Pacific Islander"}
for c in [c for c in df.select_dtypes(include="object").columns if c != "patient_id"]:
    df[c] = df[c].astype(str).str.strip().replace("nan", np.nan)
df["race"] = df["race"].replace(MISSING_TOKENS, "Unknown").fillna("Unknown").replace(RACE_LABELS)
df["race"] = df["race"].where(df["race"].isin(set(RACE_LABELS.values()) | {"Unknown"}), "Unknown")
df["age"] = df.groupby("cancer_type")["age"].transform(lambda s: s.fillna(s.median()))
df["age"] = df["age"].fillna(df["age"].median())
df["age_group"] = pd.cut(df["age"], bins=[0, 40, 60, 75, 120], labels=["Under 40", "40 to 59", "60 to 74", "75 and above"],
                         right=False).astype(str)
df = pd.read_csv(StringIO(df.to_csv(index=False)))
assert len(df) == 10930 and int(df["event"].sum()) == 3543
strata = df["event"].astype(str) + "|" + df["cancer_type"].astype(str)
rare = strata.value_counts()[lambda s: s < 10].index
strata = strata.where(~strata.isin(rare), other="RARE")
df_train, df_test = train_test_split(df, test_size=0.2, random_state=RANDOM_STATE, stratify=strata)
df_train, df_test = df_train.reset_index(drop=True), df_test.reset_index(drop=True)
time_train, event_train = df_train["survival_time"].to_numpy(float), df_train["event"].to_numpy(int)
time_test, event_test = df_test["survival_time"].to_numpy(float), df_test["event"].to_numpy(int)
print("cohort", df.shape, "train", len(df_train), int(event_train.sum()), "test", len(df_test), int(event_test.sum()),
      "mean age train/test", round(df_train["age"].mean(), 2), round(df_test["age"].mean(), 2))
assert (len(df_train), int(event_train.sum()), len(df_test), int(event_test.sum())) == (8744, 2835, 2186, 708)

# ---------------------------------------------------------------- design matrix
REFERENCE = {"sex": "Female", "tumor_stage_group": "Stage I", "cancer_type": "BRCA", "race": "White"}
CATS = ["sex", "tumor_stage_group", "cancer_type", "race"]


def ordered(series, ref):
    lv = list(series.dropna().unique())
    return [ref] + sorted(c for c in lv if c != ref)


LEVELS = {c: ordered(df_train[c], REFERENCE[c]) for c in CATS}
AGE_MEAN = float(df_train["age"].mean())
AGE_SD = float(df_train["age"].std(ddof=0))
FEATURES = ["age"] + [f"{c}_{lv}" for c in CATS for lv in LEVELS[c][1:]]


def design(frame):
    X = np.zeros((len(frame), len(FEATURES)), dtype="float32")
    X[:, 0] = (frame["age"].to_numpy(float) - AGE_MEAN) / AGE_SD
    idx = {f: i for i, f in enumerate(FEATURES)}
    for c in CATS:
        vals = frame[c].astype(str).to_numpy()
        for row, v in enumerate(vals):
            k = f"{c}_{v}"
            if k in idx:
                X[row, idx[k]] = 1.0
    return X


x_train, x_test = design(df_train), design(df_test)
print(f"age scaler mean {AGE_MEAN:.3f} sd {AGE_SD:.3f}; features {len(FEATURES)} (notebook: 59.000 / 14.412 / 44)")
assert len(FEATURES) == 44 and abs(AGE_MEAN - 59.0) < 0.01 and abs(AGE_SD - 14.412) < 0.01

# ---------------------------------------------------------------- Kaplan-Meier export
GRID = np.round(np.arange(0, 3650 + 1, 30.4375), 2)  # monthly grid, 10 years
TICKS = [0, 365, 730, 1095, 1461, 1826, 2191, 2557, 2922, 3287, 3652]


def km_curve(t, e, ci=False):
    k = KaplanMeierFitter().fit(t, e)
    s = k.survival_function_at_times(GRID).to_numpy()
    out = {"s": [r(v, 4) for v in s],
           "n": int(len(t)), "events": int(np.sum(e)),
           "median": r(k.median_survival_time_, 1),
           "atRisk": [int((t >= x).sum()) for x in TICKS],
           "at": {str(y): r(float(k.survival_function_at_times(y * YEAR).iloc[0]), 4) for y in [1, 3, 5, 10]}}
    # cut the curve where fewer than 5 patients remain at risk
    last = GRID[np.searchsorted(GRID, np.sort(t)[-5], side="right") - 1] if len(t) > 5 else 0
    out["until"] = r(float(last), 1)
    if ci:
        c = k.confidence_interval_survival_function_
        idx = np.clip(c.index.searchsorted(GRID, side="right") - 1, 0, len(c) - 1)
        out["lo"] = [r(v, 4) for v in c.iloc[idx, 0].to_numpy()]
        out["hi"] = [r(v, 4) for v in c.iloc[idx, 1].to_numpy()]
    return out


T, E = df["survival_time"].to_numpy(float), df["event"].to_numpy(int)
km = {"grid": [float(g) for g in GRID], "ticks": TICKS, "overall": km_curve(T, E, ci=True), "groups": {}}
STAGE_ORDER = ["Stage 0", "Stage I", "Stage II", "Stage III", "Stage IV", "Unknown"]
AGE_ORDER = ["Under 40", "40 to 59", "60 to 74", "75 and above"]
RACE_ORDER = ["White", "Black or African American", "Asian", "American Indian or Alaska Native",
              "Native Hawaiian or Pacific Islander", "Unknown"]
group_defs = {
    "tumor_stage_group": STAGE_ORDER,
    "sex": ["Female", "Male"],
    "age_group": AGE_ORDER,
    "race": RACE_ORDER,
    "cancer_type": sorted(df["cancer_type"].unique()),
}
logrank = {}
for col, order in group_defs.items():
    g = {}
    for lv in order:
        m = (df[col] == lv).to_numpy()
        if m.sum() == 0:
            continue
        g[lv] = km_curve(T[m], E[m], ci=(col != "cancer_type"))
    km["groups"][col] = g
    res = multivariate_logrank_test(T, df[col], E)
    logrank[col] = {"stat": r(res.test_statistic, 4), "df": int(res.degrees_of_freedom), "p": float(res.p_value)}
pairs = []
for a, b in [("Stage I", "Stage II"), ("Stage II", "Stage III"), ("Stage III", "Stage IV")]:
    ma, mb = (df["tumor_stage_group"] == a).to_numpy(), (df["tumor_stage_group"] == b).to_numpy()
    res = logrank_test(T[ma], T[mb], E[ma], E[mb])
    pairs.append({"a": a, "b": b, "stat": r(res.test_statistic, 4), "p": float(res.p_value)})
km["logrank"] = logrank
km["pairwise"] = pairs
rev = KaplanMeierFitter().fit(T, 1 - E)
print("logrank", {k: v["stat"] for k, v in logrank.items()})

# ---------------------------------------------------------------- cohort descriptives
by_type = []
for ct, g in df.groupby("cancer_type"):
    k = KaplanMeierFitter().fit(g["survival_time"], g["event"])
    by_type.append({"code": ct, "n": int(len(g)), "events": int(g["event"].sum()),
                    "rate": r(g["event"].mean() * 100, 1),
                    "medianObs": r(float(g["survival_time"].median()), 0),
                    "medianKM": r(k.median_survival_time_, 0),
                    "s5": r(float(k.survival_function_at_times(5 * YEAR).iloc[0]), 3),
                    "ageMean": r(float(g["age"].mean()), 1),
                    "male": r(float((g["sex"] == "Male").mean() * 100), 1)})
stage_rows = []
for lv in STAGE_ORDER:
    g = df[df["tumor_stage_group"] == lv]
    stage_rows.append({"stage": lv, "n": int(len(g)), "events": int(g["event"].sum()),
                       "rate": r(g["event"].mean() * 100, 1)})
age_hist = np.histogram(df["age"], bins=np.arange(10, 95, 5))
surv_hist = np.histogram(df["survival_time"] / 30.44, bins=np.arange(0, 186, 6))
cohort = {
    "n": int(len(df)), "events": int(E.sum()), "censored": int((1 - E).sum()),
    "eventRate": r(E.mean() * 100, 2), "types": int(df["cancer_type"].nunique()),
    "medianFollowUp": r(rev.median_survival_time_, 0), "medianOS": r(km["overall"]["median"], 0),
    "maxFollowUp": r(float(T.max()), 0), "medianObserved": r(float(np.median(T)), 0),
    "ageMean": r(float(df["age"].mean()), 2), "ageMedian": r(float(df["age"].median()), 1),
    "ageSd": r(float(df["age"].std()), 2),
    "rawRows": 11160, "excluded": 230, "excludedRules": {"redacted": 57, "missingOS": 66, "zeroTime": 108},
    "train": {"n": int(len(df_train)), "events": int(df_train["event"].sum())},
    "test": {"n": int(len(df_test)), "events": int(df_test["event"].sum())},
    "byType": sorted(by_type, key=lambda d: -d["n"]),
    "byStage": stage_rows,
    "sex": {k: int(v) for k, v in df["sex"].value_counts().items()},
    "race": {k: int(v) for k, v in df["race"].value_counts().items()},
    "ageGroup": {k: int((df["age_group"] == k).sum()) for k in AGE_ORDER},
    "ageHist": {"edges": age_hist[1].tolist(), "counts": age_hist[0].tolist()},
    "survHist": {"edges": surv_hist[1].tolist(), "counts": surv_hist[0].tolist()},
    "eventsAtRisk": {"1": int((T >= 365).sum()), "3": int((T >= 1095).sum()), "5": int((T >= 1825).sum())},
}

# ---------------------------------------------------------------- competing risks CIF by stage (training split, as in notebook)
def classify_cr(row):
    if row["event"] == 0:
        return 0
    if pd.isna(row["dss"]):
        return -1
    return 1 if row["dss"] == 1 else 2


tr = df_train.copy()
tr["event_cr"] = tr.apply(classify_cr, axis=1)
cr = tr[tr["event_cr"] != -1]
cif = {"grid": [float(g) for g in GRID], "cancer": {}, "other": {}}
for lv in ["Stage I", "Stage II", "Stage III", "Stage IV", "Unknown"]:
    m = cr["tumor_stage_group"] == lv
    for cause, key in [(1, "cancer"), (2, "other")]:
        aj = AalenJohansenFitter(seed=RANDOM_STATE).fit(cr.loc[m, "survival_time"], cr.loc[m, "event_cr"],
                                                         event_of_interest=cause)
        cd = aj.cumulative_density_.iloc[:, 0]
        idx = np.clip(cd.index.searchsorted(GRID, side="right") - 1, 0, len(cd) - 1)
        vals = cd.iloc[idx].to_numpy()
        vals[GRID < cd.index[0]] = 0.0
        cif[key][lv] = [r(v, 4) for v in vals]
km["cif"] = cif
km["crCounts"] = {k: int(v) for k, v in tr["event_cr"].value_counts().items()}

# ---------------------------------------------------------------- Cox PH Model B (unstratified, ridge 0.01)
cox_train = pd.DataFrame(x_train, columns=FEATURES).assign(survival_time=time_train, event=event_train)
cph = CoxPHFitter(penalizer=0.01).fit(cox_train, "survival_time", "event")
risk_cox_train = cph.predict_log_partial_hazard(pd.DataFrame(x_train, columns=FEATURES)).to_numpy()
risk_cox_test = cph.predict_log_partial_hazard(pd.DataFrame(x_test, columns=FEATURES)).to_numpy()
c_cox = concordance_index(time_test, -risk_cox_test, event_test)
print(f"Cox B test C-index {c_cox:.4f} (notebook 0.7895)")
norm_mean = cph._norm_mean.reindex(FEATURES).to_numpy()
params = cph.params_.reindex(FEATURES).to_numpy()
bch = cph.baseline_cumulative_hazard_.iloc[:, 0]

PGRID = np.round(np.arange(0, 3653, 15.0), 1)  # prediction grid, 15-day steps, 10 years


def step_at(times, values, grid):
    pos = np.searchsorted(times, grid, side="right") - 1
    return np.where(pos >= 0, values[np.clip(pos, 0, None)], 0.0)


cox_H0 = step_at(bch.index.to_numpy(float), bch.to_numpy(float), PGRID)

# ---------------------------------------------------------------- SST and DeepSurv (notebook Section 6 code)
torch.set_num_threads(max(1, min(8, os.cpu_count() or 1)))
DEVICE = torch.device("cpu")


def seed_everything(seed):
    random.seed(seed); np.random.seed(seed); torch.manual_seed(seed)


def cox_loss(risk, t, e):
    idx = torch.argsort(t, descending=True, stable=True)
    rr, ee = risk[idx], e[idx]
    return -torch.sum((rr - torch.logcumsumexp(rr, 0)) * ee) / torch.clamp(ee.sum(), min=1.0)


class SoftSurvivalTrees(nn.Module):
    def __init__(self, p, n_trees=32, depth=3, temperature=1.0):
        super().__init__()
        self.depth, self.temperature = depth, temperature
        self.L = 2 ** depth
        self.I = self.L - 1
        self.w = nn.Parameter(torch.empty(n_trees, self.I, p))
        self.b = nn.Parameter(torch.zeros(n_trees, self.I))
        self.leaf = nn.Parameter(torch.zeros(n_trees, self.L))
        nn.init.xavier_uniform_(self.w)
        nodes, directions = [], []
        for leaf in range(self.L):
            node, pn, pd_ = 0, [], []
            for level in range(depth):
                right = (leaf >> (depth - 1 - level)) & 1
                pn.append(node); pd_.append(right)
                node = 2 * node + 2 if right else 2 * node + 1
            nodes.append(pn); directions.append(pd_)
        self.register_buffer("nodes", torch.tensor(nodes))
        self.register_buffer("directions", torch.tensor(directions, dtype=torch.bool))

    def forward(self, x):
        gates = torch.sigmoid((torch.einsum("bf,tnf->btn", x, self.w) + self.b.unsqueeze(0)) / self.temperature)
        selected = gates[:, :, self.nodes]
        paths = torch.where(self.directions[None, None, :, :], selected, 1 - selected).prod(-1)
        return (paths * self.leaf.unsqueeze(0)).sum(-1).mean(1)


class DeepSurv(nn.Module):
    def __init__(self, p, hidden=(64, 32)):
        super().__init__()
        layers, prev = [], p
        for w in hidden:
            layers += [nn.Linear(prev, w), nn.ReLU(), nn.BatchNorm1d(w)]
            prev = w
        layers += [nn.Linear(prev, 1)]
        self.net = nn.Sequential(*layers)
        for m in self.net:
            if isinstance(m, nn.Linear):
                nn.init.kaiming_normal_(m.weight, nonlinearity="relu")
                nn.init.zeros_(m.bias)

    def forward(self, x):
        return self.net(x).squeeze(1)


def predict(model, x):
    model.eval()
    with torch.no_grad():
        return model(torch.tensor(np.asarray(x), dtype=torch.float32)).numpy()


def fit_cox_net(model, x, t, e, seed, lr, max_epochs, weight_decay=1e-4, patience=100):
    seed_everything(seed)
    xt, tt, et = (torch.tensor(a, dtype=torch.float32) for a in (x, t, e))
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=weight_decay)
    sch = torch.optim.lr_scheduler.ReduceLROnPlateau(opt, mode="min", factor=0.5, patience=max(10, patience // 4))
    losses = []
    for ep in range(1, max_epochs + 1):
        model.train(); opt.zero_grad()
        loss = cox_loss(model(xt), tt, et)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 5.0)
        opt.step()
        sch.step(float(loss.detach()))
        losses.append(float(loss.detach()))
    model.eval()
    return model, losses


SEED = RANDOM_STATE
seed_everything(SEED)
t0 = time.time()
sst, sst_loss = fit_cox_net(SoftSurvivalTrees(44, n_trees=64, depth=3, temperature=1.0),
                            x_train, time_train, event_train, SEED, 2e-3, 1151)
print(f"SST trained in {time.time() - t0:.0f}s")
t0 = time.time()
ds, ds_loss = fit_cox_net(DeepSurv(44, hidden=(64, 32)), x_train, time_train, event_train,
                          SEED, 1e-3, 110, weight_decay=1e-3)
print(f"DeepSurv trained in {time.time() - t0:.0f}s")

risk = {
    "cox": (risk_cox_train, risk_cox_test),
    "sst": (predict(sst, x_train), predict(sst, x_test)),
    "deepsurv": (predict(ds, x_train), predict(ds, x_test)),
}
cidx = {k: concordance_index(time_test, -v[1], event_test) for k, v in risk.items()}
cidx_train = {k: concordance_index(time_train, -v[0], event_train) for k, v in risk.items()}
print("replica test C-index", {k: round(v, 4) for k, v in cidx.items()})


def breslow(t, e, rk):
    order = np.argsort(t)
    ts, es = t[order], e[order]
    shift = float(rk.max())
    ex = np.exp(rk[order] - shift)
    rs = np.cumsum(ex[::-1])[::-1]
    evt = np.unique(ts[es == 1])
    inc = np.empty(len(evt))
    for i, tk in enumerate(evt):
        first = np.searchsorted(ts, tk, side="left")
        inc[i] = np.sum((ts == tk) & (es == 1)) / rs[first]
    return evt, np.cumsum(inc), shift


base = {}
for k in ["sst", "deepsurv"]:
    bt, bh, sh = breslow(time_train, event_train, risk[k][0])
    base[k] = {"H0": step_at(bt, bh, PGRID), "shift": sh}
base["cox"] = {"H0": cox_H0, "shift": 0.0}


def surv_matrix(key, rk, times):
    H0 = np.interp(times, PGRID, base[key]["H0"])  # grid is fine (15 days); interpolation of a step is negligible
    if key == "cox":
        lp = rk  # predict_log_partial_hazard is already centred on the training mean
    else:
        lp = rk - base[key]["shift"]
    return np.clip(np.exp(-np.outer(np.exp(lp), H0)), 1e-8, 1.0)


# sanity: lifelines survival function for Cox should match our centered formula
lf = cph.predict_survival_function(pd.DataFrame(x_test[:5], columns=FEATURES), times=[365, 1825]).T.to_numpy()
ours = surv_matrix("cox", risk_cox_test[:5], np.array([365.0, 1825.0]))
print("Cox survival check max diff", float(np.abs(lf - ours).max()))

# ---------------------------------------------------------------- evaluation curves (IPCW Brier, Uno AUC, calibration)
km_cens = KaplanMeierFitter().fit(time_train, 1 - event_train)


def G(t):
    return np.clip(km_cens.survival_function_at_times(np.atleast_1d(t)).to_numpy(), 1e-8, 1)


t_lower = max(30.0, float(np.percentile(time_test[event_test == 1], 2.5)))
t_upper = float(min(np.percentile(time_test, 90), 5 * YEAR, time_test.max() * 0.95, time_train.max() * 0.95))
eval_times = np.linspace(t_lower, t_upper, 60)
G_Ti = G(time_test)


def brier_curve(S):
    out = []
    for j, t in enumerate(eval_times):
        case = (time_test <= t) & (event_test == 1)
        alive = time_test > t
        val = np.zeros(len(time_test))
        val[case] = S[case, j] ** 2 / G_Ti[case]
        val[alive] = (1 - S[alive, j]) ** 2 / G(t)[0]
        out.append(val.mean())
    return np.array(out)


def ibs(curve):
    return float(np.trapezoid(curve, eval_times) / (eval_times[-1] - eval_times[0]))


surv_eval = {k: surv_matrix(k, risk[k][1], eval_times) for k in risk}
km_train = KaplanMeierFitter().fit(time_train, event_train)
S_km = np.tile(km_train.survival_function_at_times(eval_times).to_numpy(), (len(time_test), 1))
brier = {k: brier_curve(S) for k, S in surv_eval.items()}
brier["km"] = brier_curve(S_km)
ibs_rep = {k: ibs(v) for k, v in brier.items()}
print("replica IBS", {k: round(v, 4) for k, v in ibs_rep.items()})

auc_times = np.linspace(max(eval_times[0], 180), eval_times[-1], 30)


def uno_auc(rk, t):
    case = (time_test <= t) & (event_test == 1)
    ctrl = time_test > t
    w = 1.0 / G_Ti[case]
    rc, rn = rk[case][:, None], rk[ctrl][None, :]
    score = (rc > rn) + 0.5 * (rc == rn)
    return float((w[:, None] * score).sum() / (w.sum() * ctrl.sum()))


auc = {k: [uno_auc(v[1], t) for t in auc_times] for k, v in risk.items()}


def calibration(S_at, horizon):
    pred = S_at
    bins = pd.qcut(pred, 10, labels=False, duplicates="drop")
    pts = []
    for b in np.unique(bins):
        m = bins == b
        if m.sum() < 20:
            continue
        k = KaplanMeierFitter().fit(time_test[m], event_test[m])
        pts.append([r(float(pred[m].mean()), 4), r(float(k.survival_function_at_times(horizon).iloc[0]), 4)])
    return pts


calib = {}
for k in risk:
    S3 = surv_matrix(k, risk[k][1], np.array([365.0, 1095.0, 1825.0]))
    calib[k] = {str(h): calibration(S3[:, i], h) for i, h in enumerate([365, 1095, 1825])}

# risk-group stratification on the test split (tertiles of the Cox risk)
groups_km = {}
for k in risk:
    q = np.quantile(risk[k][1], [1 / 3, 2 / 3])
    lab = np.digitize(risk[k][1], q)
    groups_km[k] = {}
    for gi, name in enumerate(["low", "mid", "high"]):
        m = lab == gi
        groups_km[k][name] = km_curve(time_test[m], event_test[m])

# distribution of predicted 5-year survival on the test split (for percentiles)
dist = {}
for k in risk:
    S5 = surv_matrix(k, risk[k][1], np.array([1826.0]))[:, 0]
    dist[k] = {"risk": [r(v, 4) for v in np.quantile(risk[k][1], np.linspace(0, 1, 101))],
               "s5": [r(v, 4) for v in np.quantile(S5, np.linspace(0, 1, 101))],
               "s5Hist": np.histogram(S5, bins=np.linspace(0, 1, 21))[0].tolist()}

# ---------------------------------------------------------------- grouped SHAP reference (age dependence) from the replica models
rng = np.random.RandomState(RANDOM_STATE)
bg_idx = rng.choice(len(df_train), size=80, replace=False)
background = df_train.iloc[bg_idx][["age", "sex", "tumor_stage_group", "cancer_type", "race"]].reset_index(drop=True)
GROUPS = ["age", "sex", "tumor_stage_group", "cancer_type", "race"]


def model_fn(key):
    if key == "cox":
        return lambda X: (X - norm_mean) @ params
    m = sst if key == "sst" else ds
    return lambda X: predict(m, X)


def grouped_shap(key, patients):
    f = model_fn(key)
    n_bg = len(background)
    from itertools import combinations
    from math import factorial
    p = len(GROUPS)
    out = np.zeros((len(patients), p))
    for i in range(len(patients)):
        pat = patients.iloc[i]
        val = {}
        rows = []
        coals = []
        for size in range(p + 1):
            for S in combinations(range(p), size):
                frame = background.copy()
                for g in S:
                    frame[GROUPS[g]] = pat[GROUPS[g]]
                rows.append(frame); coals.append(S)
        big = pd.concat(rows, ignore_index=True)
        preds = f(design(big)).reshape(len(coals), n_bg).mean(1)
        for S, v in zip(coals, preds):
            val[S] = v
        for g in range(p):
            phi = 0.0
            for S, v in val.items():
                if g in S:
                    continue
                Sg = tuple(sorted(S + (g,)))
                wgt = factorial(len(S)) * factorial(p - len(S) - 1) / factorial(p)
                phi += wgt * (val[Sg] - v)
            out[i, g] = phi
    return out


sample = df_test.sample(250, random_state=RANDOM_STATE)[GROUPS].reset_index(drop=True)
age_dep = {}
for k in ["sst", "deepsurv", "cox"]:
    sv = grouped_shap(k, sample)
    order = np.argsort(sample["age"].to_numpy())
    age_dep[k] = {"age": sample["age"].to_numpy()[order].tolist(), "shap": [r(v, 4) for v in sv[order, 0]],
                  "meanAbs": {g: r(float(np.abs(sv[:, j]).mean()), 4) for j, g in enumerate(GROUPS)}}
print("grouped SHAP mean|.|", {k: v["meanAbs"] for k, v in age_dep.items()})

# ---------------------------------------------------------------- model export
sd = sst.state_dict()
dsd = ds.state_dict()


def arr(t, d=6):
    return np.round(t.detach().cpu().numpy().astype(float), d).tolist()


def bn(prefix):
    return {"mean": arr(dsd[prefix + ".running_mean"]), "var": arr(dsd[prefix + ".running_var"]),
            "gamma": arr(dsd[prefix + ".weight"]), "beta": arr(dsd[prefix + ".bias"]), "eps": 1e-5}


models = {
    "features": FEATURES, "levels": LEVELS, "ageMean": AGE_MEAN, "ageSd": AGE_SD,
    "grid": PGRID.tolist(),
    "cox": {"mean": [r(v, 6) for v in norm_mean], "beta": [r(v, 6) for v in params],
            "H0": [r(v, 6) for v in base["cox"]["H0"]], "penalizer": 0.01},
    "sst": {"w": arr(sd["w"]), "b": arr(sd["b"]), "leaf": arr(sd["leaf"]), "temperature": 1.0, "depth": 3,
            "H0": [r(v, 8) for v in base["sst"]["H0"]], "shift": base["sst"]["shift"],
            "config": {"trees": 64, "depth": 3, "lr": 0.002, "epochs": 1151, "weightDecay": 1e-4}},
    "deepsurv": {"layers": [
        {"W": arr(dsd["net.0.weight"]), "b": arr(dsd["net.0.bias"]), "bn": bn("net.2")},
        {"W": arr(dsd["net.3.weight"]), "b": arr(dsd["net.3.bias"]), "bn": bn("net.5")},
        {"W": arr(dsd["net.6.weight"]), "b": arr(dsd["net.6.bias"])}],
        "H0": [r(v, 8) for v in base["deepsurv"]["H0"]], "shift": base["deepsurv"]["shift"],
        "config": {"hidden": [64, 32], "lr": 0.001, "epochs": 110, "weightDecay": 1e-3}},
    "background": background.to_dict(orient="records"),
    "replica": {k: {"testC": r(cidx[k], 4), "trainC": r(cidx_train[k], 4), "ibs": r(ibs_rep[k], 4)} for k in risk},
    "distribution": dist,
    "check": {"patients": df_test.iloc[:3][GROUPS].to_dict(orient="records"),
              "risk": {k: [r(float(v), 5) for v in risk[k][1][:3]] for k in risk}},
}
evaluation = {
    "evalTimes": [r(v, 1) for v in eval_times], "brier": {k: [r(v, 5) for v in c] for k, c in brier.items()},
    "ibsReplica": {k: r(v, 4) for k, v in ibs_rep.items()},
    "aucTimes": [r(v, 1) for v in auc_times], "auc": {k: [r(v, 4) for v in c] for k, c in auc.items()},
    "calibration": calib, "riskGroups": groups_km, "ageDependence": age_dep,
    "trainingLoss": {"sst": [r(v, 4) for v in sst_loss[::10]], "deepsurv": [r(v, 4) for v in ds_loss]},
}

# ---------------------------------------------------------------- synthetic demo dataset for the upload page
# Simulated from the Cox model with an Indonesian-style case mix; clearly labelled as synthetic.
rng = np.random.RandomState(7)
mix = {"BRCA": .26, "CESC": .16, "LUAD": .12, "COAD": .1, "LIHC": .09, "OV": .07, "STAD": .06, "HNSC": .07, "THCA": .07}
names_id = {"BRCA": "Payudara", "CESC": "Serviks", "LUAD": "Paru (adenokarsinoma)", "COAD": "Kolorektal",
            "LIHC": "Hati", "OV": "Ovarium", "STAD": "Lambung", "HNSC": "Kepala dan leher", "THCA": "Tiroid"}
N = 640
types = rng.choice(list(mix), size=N, p=np.array(list(mix.values())) / sum(mix.values()))
female_only = {"BRCA", "CESC", "OV"}
sex = np.where(np.isin(types, list(female_only)), "Female", np.where(rng.rand(N) < 0.55, "Male", "Female"))
sex[(types == "BRCA") & (rng.rand(N) < 0.01)] = "Male"
age = np.clip(np.round(rng.normal(53, 12, N)), 18, 89)
stage = rng.choice(["Stage I", "Stage II", "Stage III", "Stage IV", "Unknown"], size=N, p=[.14, .27, .33, .19, .07])
syn = pd.DataFrame({"age": age, "sex": sex, "tumor_stage_group": stage, "cancer_type": types, "race": "Asian"})
lp = (design(syn) - norm_mean) @ params
U = rng.rand(N)
target = -np.log(U) / np.exp(lp)  # H0(T) = target
H0_full = bch.to_numpy(float); tt = bch.index.to_numpy(float)
Tsim = np.interp(target, H0_full, tt, right=tt[-1] * 1.2)
C = rng.uniform(200, 2600, N)
Tobs = np.maximum(1, np.round(np.minimum(Tsim, C)))
Eobs = (Tsim <= C).astype(int)
roman = {"Stage I": "I", "Stage II": "II", "Stage III": "III", "Stage IV": "IV", "Unknown": ""}
demo = pd.DataFrame({
    "id_pasien": [f"RS-{2021 + i % 4}-{1000 + i:04d}" for i in range(N)],
    "usia": age.astype(int),
    "jenis_kelamin": np.where(sex == "Male", "Laki-laki", "Perempuan"),
    "stadium": [("Stadium " + roman[s]) if roman[s] else "Tidak diketahui" for s in stage],
    "jenis_kanker": [names_id[t] for t in types],
    "lama_pemantauan_hari": Tobs.astype(int),
    "status": np.where(Eobs == 1, "Meninggal", "Hidup"),
    "asal_rujukan": rng.choice(["Surabaya", "Sidoarjo", "Gresik", "Malang", "Mojokerto"], size=N),
})
demo.to_csv(os.path.join(OUT, "demo-rs-sintetis.csv"), index=False)
print("demo deaths", int(Eobs.sum()), "of", N)

dump("cohort.json", cohort)
dump("km.json", km)
dump("models.json", models)
dump("evaluation.json", evaluation)
print(f"done in {time.time() - t0_all:.0f}s")
