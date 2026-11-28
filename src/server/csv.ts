// Turning a bank CSV into transactions. Pure functions: no files, no database.
// This is the one place that knows how text becomes dates, integer cents, merchant keys
// and transaction identities.

export type CsvRecord = { line: number; fields: string[] };

export type ParsedRow = {
  date: string;
  description: string;
  amountCents: number;
  merchantKey: string;
  identity: string;
};

/**
 * RFC 4180 records: quoted fields may hold commas, newlines and doubled quotes.
 * `line` is the 1-based line the record starts on. Blank lines are skipped.
 */
export function parseCsv(text: string): CsvRecord[] {
  const src = text.startsWith("﻿") ? text.slice(1) : text;
  const records: CsvRecord[] = [];
  let fields: string[] = [];
  let field = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  let i = 0;

  const endRecord = () => {
    fields.push(field);
    if (fields.length > 1 || fields[0] !== "") records.push({ line: start, fields });
    fields = [];
    field = "";
  };

  while (i < src.length) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"';
        i += 2;
        continue;
      }
      if (ch === '"') quoted = false;
      else {
        if (ch === "\n") line++;
        field += ch;
      }
      i++;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      fields.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      endRecord();
      line++;
      start = line;
    } else field += ch;
    i++;
  }
  if (field !== "" || fields.length > 0) endRecord();
  return records;
}

/** "-1,234.56" -> -123456. Text to integer cents with no float step; null if it is not an amount. */
export function parseAmountCents(text: string): number | null {
  const m = /^([+-]?)\$?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const whole = Number((m[2] ?? "").replaceAll(",", ""));
  const fraction = Number((m[3] ?? "").padEnd(2, "0"));
  const cents = whole * 100 + fraction;
  if (!Number.isSafeInteger(cents)) return null;
  return m[1] === "-" && cents !== 0 ? -cents : cents;
}

/** "2024-03-05" or "3/5/2024" -> "2024-03-05". Null for anything else, including impossible dates. */
export function parseDate(text: string): string | null {
  const t = text.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  const [y, mo, d] = iso ? [iso[1], iso[2], iso[3]] : us ? [us[3], us[1], us[2]] : [];
  if (y === undefined || mo === undefined || d === undefined) return null;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  if (month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
  if (day > daysInMonth) return null;
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Upper-cased, digits and punctuation other than `*` removed, whitespace collapsed. */
export function merchantKey(description: string): string {
  return description
    .toUpperCase()
    .replace(/[^\p{L}\s*]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The description as identity sees it. Digits stay, so CHECK 101 and CHECK 102 are different. */
export function normalizeDescription(description: string): string {
  return description.trim().replace(/\s+/g, " ").toUpperCase();
}

const COLUMNS = ["date", "description", "amount"] as const;

/** A whole file to rows, or the first problem in it. Any problem means nothing from the file is used. */
export function parseTransactions(text: string): { ok: true; rows: ParsedRow[] } | { ok: false; error: string } {
  const [header, ...records] = parseCsv(text);
  if (!header) return { ok: false, error: "The file is empty" };
  const names = header.fields.map((h) => h.trim().toLowerCase());
  const [di, si, ai] = COLUMNS.map((c) => names.indexOf(c));
  if (di === undefined || si === undefined || ai === undefined || di < 0 || si < 0 || ai < 0) {
    return { ok: false, error: `Expected columns Date, Description, Amount; found: ${header.fields.join(", ")}` };
  }
  if (records.length === 0) return { ok: false, error: "No transactions in file" };

  const seen = new Map<string, number>();
  const rows: ParsedRow[] = [];
  for (const { line, fields } of records) {
    if (fields.length !== names.length) {
      return { ok: false, error: `Line ${line}: expected ${names.length} fields, found ${fields.length} ('${fields.join(",")}')` };
    }
    const rawDate = fields[di] ?? "";
    const description = (fields[si] ?? "").trim();
    const rawAmount = fields[ai] ?? "";
    const date = parseDate(rawDate);
    if (date === null) return { ok: false, error: `Line ${line}: not a date ('${rawDate}'); use YYYY-MM-DD or MM/DD/YYYY` };
    if (description === "") return { ok: false, error: `Line ${line}: empty description` };
    const amountCents = parseAmountCents(rawAmount);
    if (amountCents === null) return { ok: false, error: `Line ${line}: not an amount ('${rawAmount}'); use a number like -5.00, negative for money out` };

    const key = [date, amountCents, normalizeDescription(description)].join("|");
    const occurrence = (seen.get(key) ?? 0) + 1;
    seen.set(key, occurrence);
    rows.push({ date, description, amountCents, merchantKey: merchantKey(description), identity: `${key}|${occurrence}` });
  }
  return { ok: true, rows };
}
