# Architecture

## Stack
- Bun (runtime, package manager, test runner), TypeScript strict, React + Vite for the UI, Hono on Bun for the API, SQLite through `bun:sqlite`.
- Why: the bootcamp's supported stack, with the same commands on Windows, macOS and Linux. The repository starts from the kit's `stack/` scaffold; no phase scaffolds.

## How it runs
- Install: `bun install`
- Develop: `bun run dev` (Vite dev server for the UI with the API server beside it)
- Start (production mode): `bun run start`, one Bun process serving the API and the built UI, reading the port from `PORT` (default 3000) and binding to `127.0.0.1` only
- Build the UI: `bun run build` (into `dist/`)
- Health: `GET /health` answers `200 ok` once the app is ready
- Test everything: `bun run check` (`tsc --noEmit`, then `bun test`). CI runs exactly this.
- The bet's command: `bun run stats`

## Shape
- Browser UI -> HTTP API under `/api` -> SQLite file. No other processes, no outbound network calls.
- `src/server/app.ts`: the API routes under `/api`, plus `/health`.
- `src/server/db.ts`: the SQLite file and its tables (schema changes are additive), and `EVENT_TYPES`, the one list of event names the server writes and `bun run stats` reads.
- `src/server/main.ts`: production entry; reads `PORT`, `DATA_DIR` (default `data/`).
- `src/server/csv.ts` (new in Phase 1): CSV parsing, amount parsing to integer cents, date parsing, merchant key, transaction identity. Pure functions, tested beside it.
- `src/web/`: the React UI. `App.tsx` is the first screen: import, transaction table, category totals.
- `scripts/stats.ts`: the bet's command; prints the same format with no data at all.
- `fixtures/`: sample CSVs used by tests and for manual checks (no real financial data).
- Tests are `*.test.ts` beside the code, run by `bun test`.
- Data lives in one SQLite file at `data/ledger.db`, created on first start, never committed.

## Data
- **Import:** one uploaded file: file name, when, how many rows were new and how many already present.
- **Transaction:** date, description, amount in integer cents (negative is money out), merchant key, category (optional), how the category was set (by hand, or by rule), the import it came from, and an identity used for duplicate detection.
- **Rule:** merchant key (Phase 3 adds an editable pattern) -> category. Setting a category by hand creates or updates the merchant's rule and applies it to every transaction of that merchant.
- **Category:** a name; free text, created on first use.
- **Column mapping (Phase 2):** a header signature -> which columns are date, description, amount (or debit and credit), and the date format.
- **Event:** type from `EVENT_TYPES` (`import_completed`, `category_set_by_hand`, `review_done`), time, and a small JSON payload. `bun run stats` reads events and transactions.

## Key rules
- **Merchant key:** description upper-cased, digits and punctuation other than `*` removed, whitespace collapsed.
- **Transaction identity:** date + amount in cents + normalized description + its occurrence number among identical rows on that date in the file. A re-import or an overlapping file inserts only identities not already stored, inside one database transaction.
- **Money:** parsed from text straight to integer cents, never through a float; formatted only at display time.
- **Auto-categorized:** category set by rule and never set by hand on that transaction.

## Boundaries
- No secrets and no API keys; `.env.example` lists only `PORT` and `DATA_DIR`.
- No outside services. The UI loads no fonts, scripts or images from the network.
- Single user on localhost, so no auth; the server binds to `127.0.0.1`, never `0.0.0.0`.

## Decisions deferred
- Using a bank-supplied transaction ID for identity: settle once a real export shows whether it has one.
- Pattern rules beyond the merchant key (for example "contains"): Phase 3 decides, from how often merchant keys fail on real exports.
- Recurring detection tuning (5% amount tolerance): settle against three months of real data in Phase 4.
