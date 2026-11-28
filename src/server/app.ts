import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import { parseTransactions } from "./csv";
import { countEvents, importTransactions, listTransactions } from "./db";

// The API. Every route the UI calls lives under /api. /health answers once the app can serve.
export function createApp(db: Database): Hono {
  const app = new Hono();
  app.get("/health", (c) => c.text("ok"));
  app.get("/api/events/count", (c) => c.json(countEvents(db)));

  // One CSV file as multipart field `file`. A file with any bad row saves nothing.
  app.post("/api/imports", async (c) => {
    const body = await c.req.parseBody();
    const file = body["file"];
    if (!(file instanceof File)) return c.json({ error: "No file uploaded" }, 400);
    const parsed = parseTransactions(await file.text());
    if (!parsed.ok) return c.json({ error: parsed.error }, 400);
    try {
      return c.json(importTransactions(db, file.name, parsed.rows));
    } catch (e) {
      console.error(e);
      return c.json({ error: `Import failed: ${e instanceof Error ? e.message : String(e)}` }, 500);
    }
  });

  app.get("/api/transactions", (c) => c.json({ transactions: listTransactions(db) }));
  return app;
}
