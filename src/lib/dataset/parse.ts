import Papa from "papaparse";
import type { Row } from "./mapping";

export type Parsed = { columns: string[]; rows: Row[]; sheet?: string };
export const MAX_BYTES = 25 * 1024 * 1024;

export async function parseFile(file: File): Promise<Parsed> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const sheet = wb.SheetNames.includes("TCGA-CDR") ? "TCGA-CDR" : wb.SheetNames[0];
    const rows = XLSX.utils.sheet_to_json<Row>(wb.Sheets[sheet], { defval: null, raw: true });
    const columns = rows.length ? Object.keys(rows[0]).filter((c) => !/^__EMPTY/.test(c)) : [];
    return { columns, rows, sheet };
  }
  if (name.endsWith(".json")) {
    const data = JSON.parse(await file.text());
    const rows: Row[] = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
    return { columns: rows.length ? Object.keys(rows[0]) : [], rows };
  }
  return parseText(await file.text());
}

export function parseText(text: string): Parsed {
  const res = Papa.parse<Row>(text.replace(/^﻿/, ""), { header: true, skipEmptyLines: "greedy", dynamicTyping: false, transformHeader: (h) => h.trim() });
  const columns = (res.meta.fields ?? []).filter((c) => c && !/^Unnamed/i.test(c));
  return { columns, rows: res.data };
}
