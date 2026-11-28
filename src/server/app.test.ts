import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import type { Hono } from "hono";
import { createApp } from "./app";
import { openDb, recordEvent } from "./db";

let dir: string;
let db: Database;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "app-test-"));
  db = openDb(join(dir, "app.db"));
});

afterEach(() => {
  db.close(); // close before deleting: Windows refuses to delete an open file
  rmSync(dir, { recursive: true, force: true });
});

test("health answers ok", async () => {
  const res = await createApp(db).request("/health");
  expect(res.status).toBe(200);
  expect(await res.text()).toBe("ok");
});

test("events are counted by type, with zeros for types not seen", async () => {
  expect(await (await createApp(db).request("/api/events/count")).json()).toEqual({ opened: 0 });
  recordEvent(db, "opened");
  recordEvent(db, "opened");
  expect(await (await createApp(db).request("/api/events/count")).json()).toEqual({ opened: 2 });
});

test("stats prints the same format with no database at all", () => {
  const empty = mkdtempSync(join(tmpdir(), "stats-test-"));
  try {
    const p = Bun.spawnSync(["bun", "scripts/stats.ts"], { env: { ...process.env, DATA_DIR: empty }, stdout: "pipe" });
    expect(p.stdout.toString().trim()).toBe("opened 0");
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});

type Listed = { id: number; date: string; description: string; amountCents: number };
const SAMPLE_ROWS = 6;

async function upload(app: Hono, name: string): Promise<Response> {
  const text = await Bun.file(join(import.meta.dir, "..", "..", "fixtures", name)).text();
  const form = new FormData();
  form.append("file", new File([text], name, { type: "text/csv" }));
  return app.request("/api/imports", { method: "POST", body: form });
}

async function listed(app: Hono): Promise<Listed[]> {
  const res = await app.request("/api/transactions");
  expect(res.status).toBe(200);
  return ((await res.json()) as { transactions: Listed[] }).transactions;
}

test("import shows transactions", async () => {
  const app = createApp(db);
  expect(await listed(app)).toEqual([]);
  const res = await upload(app, "sample.csv");
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ fileName: "sample.csv", added: SAMPLE_ROWS, alreadyPresent: 0 });
  const rows = await listed(app);
  expect(rows).toHaveLength(SAMPLE_ROWS);
  expect(rows[0]).toMatchObject({ date: "2024-03-04", description: "PARKING METER #12", amountCents: -10 });
  expect(rows.map((r) => r.description)).toContain("CORNER MARKET, DOWNTOWN");
  expect(rows.every((r) => Number.isInteger(r.amountCents))).toBe(true);
});

test("re-import adds nothing and says so", async () => {
  const app = createApp(db);
  await upload(app, "sample.csv");
  const again = await upload(app, "sample.csv");
  expect(again.status).toBe(200);
  expect(await again.json()).toMatchObject({ added: 0, alreadyPresent: SAMPLE_ROWS });
  const rows = await listed(app);
  expect(rows).toHaveLength(SAMPLE_ROWS);
  expect(rows.filter((r) => r.description === "COFFEE SHOP")).toHaveLength(2);
  expect(db.query("SELECT new_count, existing_count FROM imports ORDER BY id").all()).toEqual([
    { new_count: SAMPLE_ROWS, existing_count: 0 },
    { new_count: 0, existing_count: SAMPLE_ROWS },
  ]);
});

test("stored amounts are exact cents", async () => {
  const app = createApp(db);
  await upload(app, "sample.csv");
  const rows = await listed(app);
  expect(rows.reduce((sum, r) => sum + r.amountCents, 0)).toBe(250000 - 350 - 350 - 4217 - 10 - 20);
  const meters = rows.filter((r) => r.description.startsWith("PARKING METER"));
  expect(meters.reduce((sum, r) => sum + r.amountCents, 0)).toBe(-30);
});

test("US dates and reordered headers are stored as ISO dates", async () => {
  const app = createApp(db);
  expect((await upload(app, "sample-us-dates.csv")).status).toBe(200);
  expect((await listed(app)).map((r) => [r.date, r.amountCents])).toEqual([
    ["2024-03-15", -1200],
    ["2024-03-09", -123456],
  ]);
});

test("a malformed file is reported by line and saves nothing", async () => {
  const app = createApp(db);
  const res = await upload(app, "malformed.csv");
  expect(res.status).toBe(400);
  expect(((await res.json()) as { error: string }).error).toStartWith("Line 3:");
  expect(await listed(app)).toEqual([]);
  expect(db.query("SELECT COUNT(*) AS n FROM imports").get()).toEqual({ n: 0 });
});

test("wrong headers name the expected columns", async () => {
  const form = new FormData();
  form.append("file", new File(["Posted,Memo,Value\n2024-01-01,X,1\n"], "bank.csv"));
  const res = await createApp(db).request("/api/imports", { method: "POST", body: form });
  expect(res.status).toBe(400);
  expect(((await res.json()) as { error: string }).error).toContain("Expected columns Date, Description, Amount");
});

test("an upload without a file is refused", async () => {
  const res = await createApp(db).request("/api/imports", { method: "POST", body: new FormData() });
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: "No file uploaded" });
});

test("transactions persist across a restart", async () => {
  await upload(createApp(db), "sample.csv");
  const before = await listed(createApp(db));
  db.close();
  db = openDb(join(dir, "app.db")); // reassigned so afterEach closes the reopened handle
  expect(await listed(createApp(db))).toEqual(before);
});
