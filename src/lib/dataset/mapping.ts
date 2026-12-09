import { cancerNames } from "@/data/research";

export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;
export type Field = "time" | "event" | "age" | "sex" | "stage" | "cancer" | "race" | "group";
export type Mapping = Partial<Record<Field, string>>;
export type TimeUnit = "days" | "months" | "years";

const PATTERNS: Record<Exclude<Field, "group">, RegExp[]> = {
  time: [/^os[._ ]?time$/i, /^survival[._ ]?time$/i, /^(lama|durasi)[._ ]?(pemantauan|hidup|survival|follow)/i, /^(futime|time|days|os[._ ]?days|follow[._ ]?up([._ ]?days)?)$/i, /time|lama|durasi|hari|days|month|bulan/i],
  event: [/^os$/i, /^(event|status|vital[._ ]?status|fustat|death|dead|meninggal)$/i, /status|event|meninggal|death|censor/i],
  age: [/^age[._ ]?at[._ ]?(initial|diagnosis)/i, /^(age|usia|umur)$/i, /age|usia|umur/i],
  sex: [/^(sex|gender|jenis[._ ]?kelamin|jk)$/i, /sex|gender|kelamin/i],
  stage: [/^tumor[._ ]?stage[._ ]?group$/i, /^ajcc[._ ]?pathologic[._ ]?tumor[._ ]?stage$/i, /^(stage|stadium)$/i, /stage|stadium/i],
  cancer: [/^(type|cancer[._ ]?type|jenis[._ ]?kanker|tumor[._ ]?type)$/i, /kanker|cancer|primary[._ ]?site|diagnos/i],
  race: [/^(race|ras|etnis|ethnicity)$/i, /race|ethnic|etnis/i],
};

export function detectMapping(columns: string[], rows: Row[]): { mapping: Mapping; unit: TimeUnit } {
  const used = new Set<string>();
  const mapping: Mapping = {};
  (Object.keys(PATTERNS) as Exclude<Field, "group">[]).forEach((field) => {
    for (const re of PATTERNS[field]) {
      const hit = columns.find((c) => !used.has(c) && re.test(c) && !/histolog|dss|pfi|dfi|death_days|last_contact|clinical_stage/i.test(c));
      if (hit) {
        mapping[field] = hit;
        used.add(hit);
        break;
      }
    }
  });
  // the event column must have few distinct values
  if (mapping.event) {
    const distinct = new Set(rows.slice(0, 2000).map((r) => String(r[mapping.event!] ?? ""))).size;
    if (distinct > 6) delete mapping.event;
  }
  let unit: TimeUnit = "days";
  if (mapping.time) {
    if (/month|bulan/i.test(mapping.time)) unit = "months";
    else if (/year|tahun/i.test(mapping.time)) unit = "years";
    else {
      const vals = rows.map((r) => toNumber(r[mapping.time!])).filter((v): v is number => v !== null).sort((a, b) => a - b);
      const med = vals[Math.floor(vals.length / 2)] ?? 0;
      if (med > 0 && med < 15) unit = "years";
      else if (med >= 15 && med < 90 && vals[vals.length - 1] < 400) unit = "months";
    }
  }
  return { mapping, unit };
}

export function toNumber(v: Cell): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "boolean") return v ? 1 : 0;
  let s = String(v).trim();
  if (!s) return null;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const DEATH = /^(1|1\.0|dead|deceased|died|death|meninggal|wafat|mati|yes|ya|true|event)$/i;
export function guessDeathValues(values: string[]): string[] {
  return values.filter((v) => DEATH.test(v.trim()));
}

export function normSex(v: Cell): string | null {
  const s = String(v ?? "").trim().toLowerCase();
  if (!s) return null;
  if (/^(m|male|laki|laki-laki|laki laki|pria|l|man|lk)$/.test(s)) return "Male";
  if (/^(f|female|perempuan|wanita|p|woman|pr)$/.test(s)) return "Female";
  return null;
}

const ROMAN: Record<string, string> = { i: "Stage I", ii: "Stage II", iii: "Stage III", iv: "Stage IV", "1": "Stage I", "2": "Stage II", "3": "Stage III", "4": "Stage IV" };
export function normStage(v: Cell): string | null {
  if (v === null || v === undefined) return "Unknown";
  let s = String(v).trim().toLowerCase();
  if (!s || /not available|not applicable|unknown|tidak diketahui|discrepancy|not evaluated|^nan$|^-$|^stage x$|^i\/ii nos$/.test(s)) return "Unknown";
  s = s.replace(/stadium|std\.?/g, "stage").replace(/\s+/g, " ");
  if (/^(is|tis|stage is|stage tis|stage 0is|0is|0|stage 0)$/.test(s) || s.includes("stage 0")) return "Stage 0";
  let m = s.match(/stage\s*(iv|iii|ii|i)(?![a-z0-9])/) || s.match(/stage\s*(iv|iii|ii|i)/) || s.match(/^(iv|iii|ii|i)[abc0-9]*$/);
  if (m) return ROMAN[m[1]];
  m = s.match(/^(?:stage\s*)?([1-4])[abc]?$/);
  if (m) return ROMAN[m[1]];
  return "Unknown";
}

const SYN: [RegExp, string][] = [
  [/payudara|breast|mammae/, "BRCA"],
  [/serviks|cervix|cervical|leher rahim/, "CESC"],
  [/paru.*(skuamosa|squamous)|lung.*squamous/, "LUSC"],
  [/paru|lung/, "LUAD"],
  [/rektum|rectum|rectal/, "READ"],
  [/kolorektal|kolon|colon|colorectal|usus besar/, "COAD"],
  [/hati|liver|hepato/, "LIHC"],
  [/ovarium|ovary|ovarian|indung telur/, "OV"],
  [/lambung|stomach|gastric/, "STAD"],
  [/kepala.*leher|head.*neck|nasofaring|nasopharyn|laring|oral|mulut/, "HNSC"],
  [/tiroid|thyroid/, "THCA"],
  [/prostat/, "PRAD"],
  [/pankreas|pancrea/, "PAAD"],
  [/ginjal.*kromofob|chromophobe/, "KICH"],
  [/ginjal.*papil|renal.*papil/, "KIRP"],
  [/ginjal|kidney|renal/, "KIRC"],
  [/kandung kemih|bladder|urotel/, "BLCA"],
  [/esofagus|kerongkongan|esophag|oesophag/, "ESCA"],
  [/karsinosarkoma|carcinosarcoma/, "UCS"],
  [/endometri|uterus|rahim|corpus/, "UCEC"],
  [/uvea|uveal/, "UVM"],
  [/melanoma|kulit|skin/, "SKCM"],
  [/glioblastoma|gbm/, "GBM"],
  [/glioma|astrositoma|astrocytoma|oligodendro/, "LGG"],
  [/leukemia|leukaemia|aml/, "LAML"],
  [/limfoma|lymphoma/, "DLBC"],
  [/sarkoma|sarcoma/, "SARC"],
  [/testis|testic|seminoma/, "TGCT"],
  [/timoma|thymoma|timus/, "THYM"],
  [/mesotel/, "MESO"],
  [/kolangio|cholangio|saluran empedu|bile duct/, "CHOL"],
  [/feokromo|pheochromo|paraganglioma/, "PCPG"],
  [/adrenal|adrenokortik|adrenocortic/, "ACC"],
];
export function normCancer(v: Cell): string | null {
  const raw = String(v ?? "").trim();
  if (!raw) return null;
  const up = raw.toUpperCase().replace(/^TCGA-/, "");
  if (cancerNames[up]) return up;
  const s = raw.toLowerCase();
  for (const [code, n] of Object.entries(cancerNames)) if (s === n.en.toLowerCase() || s === n.id.toLowerCase()) return code;
  for (const [re, code] of SYN) if (re.test(s)) return code;
  return null;
}

export function normRace(v: Cell): string {
  const s = String(v ?? "").trim().toLowerCase();
  if (!s) return "Unknown";
  if (/white|kulit putih|kaukasia|caucasian/.test(s)) return "White";
  if (/black|african|kulit hitam/.test(s)) return "Black or African American";
  if (/asian|asia|indonesia|melayu|jawa|sunda|tionghoa|chinese|japan|korea|india/.test(s)) return "Asian";
  if (/american indian|alaska/.test(s)) return "American Indian or Alaska Native";
  if (/hawai|pacific|pasifik/.test(s)) return "Native Hawaiian or Pacific Islander";
  return "Unknown";
}

export const unitToDays: Record<TimeUnit, number> = { days: 1, months: 30.4375, years: 365.25 };
