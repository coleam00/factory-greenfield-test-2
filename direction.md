# Direction

Ledger Lens is a local web app for one person to import their bank's monthly CSV, have it categorized by rules learned from their corrections, and review the month in under 10 minutes.

## It is
- A monthly review tool: import a CSV, see where the money went, compare with last month.
- Categorization by merchant rules that learn from one correction each.
- A list of recurring charges, so forgotten subscriptions surface.
- Local only: one SQLite file on the user's machine.

## It is not
- A bank connector: no bank logins, aggregators or account linking.
- A cloud product: no accounts, sign-in, sync or telemetry sent anywhere.
- An investment or net-worth tracker.
- A budgeting app (budgets and warnings are a later release).
- A tax tool (year summary export is a later release).
- Multi-currency or multi-user.

## Principles
- Data never leaves the machine. Any feature that needs a network call is out.
- Exact money: integer cents everywhere; a total that's off by a cent is a bug.
- Correct a merchant once. Anything that makes the user correct the same thing twice is a regression.
- The review is measured in minutes; a feature that adds steps to the monthly flow needs to earn them.

## Current release
See `PRD.md`.
