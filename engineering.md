# Engineering

- **One command checks everything:** `bun run check` runs type checks and every test. Every change keeps it green.
- **Tests:** every behavior change comes with a test that fails without it. Tests are `*.test.ts` beside the code. Parsing, merchant keys, identity and money math are pure functions with unit tests; API behavior is tested through the Hono app against a temporary SQLite file. Test CSVs live in `fixtures/` and contain no real financial data.
- **Runs everywhere:** commands and scripts work on Windows, macOS and Linux, and CI runs the checks on Linux and Windows. No bash-only scripts in the app, and no hard-coded paths or path separators. Tests close every file and database handle before deleting their temporary folders (Windows refuses to delete an open file).
- **Money is integer cents:** never parse, add or compare amounts as floats. Convert text to cents directly; format for display only at the edge. A test covers any new place amounts are summed.
- **No duplicates:** every import path goes through the transaction identity check inside one database transaction. A test imports the same fixture twice for any change to import.
- **Data stays local:** no outbound network calls in server or UI, no CDN assets, server binds to `127.0.0.1`. A dependency that phones home is rejected.
- **Dependencies:** add one only when it removes real work. Say why in the pull request.
- **Data:** never commit `data/`. Schema changes are additive.
- **Failures are never silent:** a save or load that fails shows the user an error and keeps what they chose. A malformed CSV row is reported by line number, and nothing from that file is saved. Once the user's data is saved, the request succeeds even if a follow-up write (an event) fails; log that failure instead of reporting the save as failed, so a retry never duplicates data.
- **UI state follows the server:** after each request, update the screen from what the server returned (or a functional state update), never from a copy taken before the request, so two quick actions can't overwrite each other.
- **Event and status names live in one list** (`EVENT_TYPES` in `src/server/db.ts`); code imports it rather than typing the strings.
- **Secrets:** none today; if one is ever added, read it from the environment and list it in `.env.example` with a fake value.
- **UI:** every screen works at 390 px wide; controls are keyboard-reachable; amounts are right-aligned with two decimals.
- **Small changes:** one outcome per pull request.
