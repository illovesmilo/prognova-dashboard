import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { hashPassword, randomId } from "./sha256";
import type { Patient } from "./models/engine";
import type { ModelKey } from "@/data/research";

declare const __BUILD_TARGET__: "file" | "server";

export type Role = "user" | "admin" | "patient";
export type User = {
  id: string;
  username: string;
  name: string;
  role: Role;
  unit: string;
  active: boolean;
  salt: string;
  hash: string;
  createdAt: string;
  lastLogin?: string;
};
export type PublicUser = Omit<User, "salt" | "hash">;
export type Prediction = {
  id: string;
  createdAt: string;
  userId: string;
  userName: string;
  label: string;
  note: string;
  patient: Patient;
  model: ModelKey;
  s1: number;
  s3: number;
  s5: number;
  median: number | null;
  band: string;
};
export type DatasetRecord = {
  id: string;
  name: string;
  fileName: string;
  uploadedAt: string;
  userId: string;
  userName: string;
  rows: number;
  used: number;
  events: number;
  medianOS: number | null;
  s5: number | null;
  cExternal: Partial<Record<ModelKey, number>> | null;
  mapping: Record<string, string>;
  status: "pending" | "approved" | "rejected";
  reviewedBy?: string;
  reviewedAt?: string;
};
export type AuditEntry = { id: string; at: string; userId: string; userName: string; action: string; detail: string };
export type Settings = {
  hospital: string;
  defaultModel: ModelKey;
  thresholds: { low: number; mid: number; high: number };
};

type Collections = {
  users: User[];
  predictions: Prediction[];
  datasets: DatasetRecord[];
  audit: AuditEntry[];
  settings: Settings;
};

export const DEFAULT_SETTINGS: Settings = {
  hospital: "Laboratorium Analisis Big Data · FMIPA UNESA",
  defaultModel: "cox",
  thresholds: { low: 0.75, mid: 0.5, high: 0.25 },
};

/** Demo accounts. The same values are listed in README.md. */
export const DEMO_ACCOUNTS = {
  user: { username: "dokter", password: "prognova-dokter" },
  admin: { username: "admin", password: "prognova-admin" },
  patient: { username: "pasien", password: "prognova-pasien" },
};

function seedUsers(): User[] {
  const now = new Date().toISOString();
  const mk = (username: string, password: string, name: string, role: Role, unit: string): User => {
    const salt = randomId();
    return { id: randomId("u_"), username, name, role, unit, active: true, salt, hash: hashPassword(password, salt), createdAt: now };
  };
  return [
    mk(DEMO_ACCOUNTS.admin.username, DEMO_ACCOUNTS.admin.password, "Administrator RS", "admin", "Instalasi Teknologi Informasi"),
    mk(DEMO_ACCOUNTS.user.username, DEMO_ACCOUNTS.user.password, "dr. Rina Kusuma", "user", "Poli Onkologi"),
    mk(DEMO_ACCOUNTS.patient.username, DEMO_ACCOUNTS.patient.password, "Budi Santoso", "patient", "Pasien"),
  ];
}

const KEYS = ["users", "predictions", "datasets", "audit", "settings"] as const;
type Key = (typeof KEYS)[number];
const LS = (k: string) => `prognova.data.${k}`;

// ---------------------------------------------------------------- persistence backends
const backend = {
  mode: "file" as "file" | "server",
  async detect() {
    if (__BUILD_TARGET__ !== "server" || location.protocol === "file:") return "file";
    try {
      const r = await fetch("./api/health", { cache: "no-store" });
      if (r.ok && (await r.json()).app === "prognova") return "server";
    } catch {
      /* no API */
    }
    return "file";
  },
  async load(k: Key): Promise<unknown | undefined> {
    if (this.mode === "server") {
      try {
        const r = await fetch(`./api/store/${k}`, { cache: "no-store" });
        if (r.status === 404) return undefined;
        if (r.ok) return await r.json();
      } catch {
        /* fall through */
      }
      return undefined;
    }
    try {
      const raw = localStorage.getItem(LS(k));
      return raw ? JSON.parse(raw) : undefined;
    } catch {
      return undefined;
    }
  },
  save(k: Key, v: unknown) {
    if (this.mode === "server") {
      void fetch(`./api/store/${k}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) }).catch(() => {});
      return;
    }
    try {
      localStorage.setItem(LS(k), JSON.stringify(v));
    } catch {
      /* quota or private mode: keep in memory */
    }
  },
};

// ---------------------------------------------------------------- session (per browser)
const SESSION_KEY = "prognova.session";
function readSession(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}
function writeSession(id: string | null, remember: boolean) {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    if (id) (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, id);
  } catch {
    /* ignore */
  }
}

type LoginResult = { ok: true; user: PublicUser } | { ok: false; reason: "invalid" | "role" | "inactive"; role?: Role };

type StoreCtx = Collections & {
  ready: boolean;
  mode: "file" | "server";
  me: PublicUser | null;
  login: (username: string, password: string, role: Role, remember: boolean) => LoginResult;
  logout: () => void;
  log: (action: string, detail?: string) => void;
  addPrediction: (p: Omit<Prediction, "id" | "createdAt" | "userId" | "userName">) => Prediction;
  deletePrediction: (id: string) => void;
  addDataset: (d: Omit<DatasetRecord, "id" | "uploadedAt" | "userId" | "userName" | "status">) => void;
  reviewDataset: (id: string, status: "approved" | "rejected") => void;
  deleteDataset: (id: string) => void;
  saveUser: (u: { id?: string; username: string; name: string; role: Role; unit: string; active: boolean; password?: string }) => "ok" | "exists" | "self";
  updateSettings: (s: Settings) => void;
  resetAll: () => void;
};

const Store = createContext<StoreCtx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<"file" | "server">("file");
  const [data, setData] = useState<Collections>({ users: [], predictions: [], datasets: [], audit: [], settings: DEFAULT_SETTINGS });
  const [meId, setMeId] = useState<string | null>(readSession);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    (async () => {
      backend.mode = await backend.detect();
      setMode(backend.mode);
      const loaded: Partial<Collections> = {};
      for (const k of KEYS) (loaded as Record<string, unknown>)[k] = await backend.load(k);
      const users0 = Array.isArray(loaded.users) && loaded.users.length ? (loaded.users as User[]) : seedUsers();
      const users = users0.some((u) => u.role === "patient") ? users0 : [...users0, seedUsers().find((u) => u.role === "patient")!];
      if (!loaded.users?.length) backend.save("users", users);
      setData({
        users,
        predictions: (loaded.predictions as Prediction[]) ?? [],
        datasets: (loaded.datasets as DatasetRecord[]) ?? [],
        audit: (loaded.audit as AuditEntry[]) ?? [],
        settings: { ...DEFAULT_SETTINGS, ...((loaded.settings as Settings) ?? {}) },
      });
      setReady(true);
    })();
  }, []);

  const commit = useCallback(<K extends Key>(k: K, v: Collections[K]) => {
    setData((d) => ({ ...d, [k]: v }));
    dataRef.current = { ...dataRef.current, [k]: v };
    backend.save(k, v);
  }, []);

  const meFull = data.users.find((u) => u.id === meId && u.active) ?? null;
  const me: PublicUser | null = useMemo(() => {
    if (!meFull) return null;
    const { salt: _s, hash: _h, ...pub } = meFull;
    return pub;
  }, [meFull]);

  const log = useCallback(
    (action: string, detail = "", who?: { id: string; name: string }) => {
      const u = who ?? (meFull ? { id: meFull.id, name: meFull.name } : { id: "-", name: "-" });
      const entry: AuditEntry = { id: randomId("a_"), at: new Date().toISOString(), userId: u.id, userName: u.name, action, detail };
      commit("audit", [entry, ...dataRef.current.audit].slice(0, 1000));
    },
    [commit, meFull],
  );

  const value: StoreCtx = {
    ...data,
    ready,
    mode,
    me,
    login: (username, password, role, remember) => {
      const uname = username.trim();
      let u = dataRef.current.users.find((x) => x.username.toLowerCase() === uname.toLowerCase());
      // Clinicians and patients register themselves: the first sign-in with a new name
      // creates the account, later sign-ins must use the same password. Admin accounts
      // are never created from the login form.
      if (!u && role !== "admin" && uname && password) {
        const salt = randomId();
        u = { id: randomId("u_"), username: uname, name: uname, role, unit: role === "patient" ? "Pasien" : "", active: true, salt, hash: hashPassword(password, salt), createdAt: new Date().toISOString() };
        dataRef.current = { ...dataRef.current, users: [...dataRef.current.users, u] };
        log("userCreate", `${uname} (${role}, self sign-up)`, { id: u.id, name: u.name });
      }
      if (!u || hashPassword(password, u.salt) !== u.hash) {
        log("loginFailed", username.trim(), { id: "-", name: username.trim() || "-" });
        return { ok: false, reason: "invalid" };
      }
      if (!u.active) return { ok: false, reason: "inactive" };
      if (u.role !== role) return { ok: false, reason: "role", role: u.role };
      const updated = dataRef.current.users.map((x) => (x.id === u.id ? { ...x, lastLogin: new Date().toISOString() } : x));
      commit("users", updated);
      writeSession(u.id, remember);
      setMeId(u.id);
      log("login", u.role, { id: u.id, name: u.name });
      const { salt: _s, hash: _h, ...pub } = u;
      return { ok: true, user: pub };
    },
    logout: () => {
      log("logout");
      writeSession(null, false);
      setMeId(null);
    },
    log: (a, d) => log(a, d),
    addPrediction: (p) => {
      const rec: Prediction = { ...p, id: randomId("p_"), createdAt: new Date().toISOString(), userId: meFull!.id, userName: meFull!.name };
      commit("predictions", [rec, ...dataRef.current.predictions]);
      log("predictSave", `${p.label || "—"} · ${p.patient.cancer_type} · ${p.model}`);
      return rec;
    },
    deletePrediction: (id) => {
      const rec = dataRef.current.predictions.find((p) => p.id === id);
      commit(
        "predictions",
        dataRef.current.predictions.filter((p) => p.id !== id),
      );
      log("predictDelete", rec?.label || id);
    },
    addDataset: (d) => {
      const rec: DatasetRecord = { ...d, id: randomId("d_"), uploadedAt: new Date().toISOString(), userId: meFull!.id, userName: meFull!.name, status: "pending" };
      commit("datasets", [rec, ...dataRef.current.datasets]);
      log("datasetUpload", `${d.name} · ${d.used}`);
    },
    reviewDataset: (id, status) => {
      commit(
        "datasets",
        dataRef.current.datasets.map((d) => (d.id === id ? { ...d, status, reviewedBy: meFull?.name, reviewedAt: new Date().toISOString() } : d)),
      );
      log("datasetReview", `${dataRef.current.datasets.find((d) => d.id === id)?.name ?? id} → ${status}`);
    },
    deleteDataset: (id) => {
      const rec = dataRef.current.datasets.find((d) => d.id === id);
      commit(
        "datasets",
        dataRef.current.datasets.filter((d) => d.id !== id),
      );
      log("datasetDelete", rec?.name ?? id);
    },
    saveUser: (u) => {
      const users = dataRef.current.users;
      const clash = users.find((x) => x.username.toLowerCase() === u.username.trim().toLowerCase() && x.id !== u.id);
      if (clash) return "exists";
      if (u.id && u.id === meFull?.id && (!u.active || u.role !== meFull.role)) return "self";
      if (u.id) {
        commit(
          "users",
          users.map((x) => {
            if (x.id !== u.id) return x;
            const next = { ...x, username: u.username.trim(), name: u.name.trim(), role: u.role, unit: u.unit.trim(), active: u.active };
            if (u.password) {
              next.salt = randomId();
              next.hash = hashPassword(u.password, next.salt);
            }
            return next;
          }),
        );
        log("userUpdate", u.username);
      } else {
        const salt = randomId();
        const rec: User = {
          id: randomId("u_"),
          username: u.username.trim(),
          name: u.name.trim(),
          role: u.role,
          unit: u.unit.trim(),
          active: u.active,
          salt,
          hash: hashPassword(u.password || "", salt),
          createdAt: new Date().toISOString(),
        };
        commit("users", [...users, rec]);
        log("userCreate", u.username);
      }
      return "ok";
    },
    updateSettings: (s) => {
      commit("settings", s);
      log("settingsUpdate", `${s.defaultModel} · ${s.thresholds.low}/${s.thresholds.mid}/${s.thresholds.high}`);
    },
    resetAll: () => {
      const users = seedUsers();
      const keepMe = users.find((u) => u.role === "admin")!;
      commit("users", users);
      commit("predictions", []);
      commit("datasets", []);
      commit("settings", DEFAULT_SETTINGS);
      commit("audit", []);
      writeSession(keepMe.id, true);
      setMeId(keepMe.id);
      log("reset", "", { id: keepMe.id, name: keepMe.name });
    },
  };

  return <Store.Provider value={value}>{children}</Store.Provider>;
}

export function useStore() {
  const c = useContext(Store);
  if (!c) throw new Error("useStore outside provider");
  return c;
}
