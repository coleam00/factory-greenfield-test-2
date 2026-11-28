# Ledger Lens: a monthly money review in under 10 minutes, without a bank login

> **Release:** first release Â· **Kind:** web app Â· **Owner:** coleam00

## Problem

I don't know what I spend on eating out or subscriptions until it's too late. Budgeting apps want my bank login, and their categories are wrong often enough that I stop trusting them. So I fall back to a spreadsheet, keep it up for about two months every January, and abandon it. The cost is money leaking into forgotten subscriptions and habits I never see in one place.

## Evidence

- The spreadsheet habit lasts about two months each January, then stops (the owner's own account).
- Budgeting apps were tried and dropped because they need a bank login and their categories are wrong (the owner's own account).
- Assumption: my bank's monthly CSV export has enough in the description to tell merchants apart. Validate by importing the last three months and counting merchants the app can't group.
- Assumption: correcting each merchant once is enough for most transactions to categorize themselves the next month. Validate with the bet below.

## Why build it, and why now

The switch: no bank login, categories that learn from me so I correct each merchant once, and a review that takes minutes instead of an evening. Today's options make me choose between handing over credentials and doing it all by hand. Now: subscriptions have crept up, and the new year is when I start this habit, so the tool has to be ready to back-fill the last three months in January.

## Users and the job

- **Primary user:** me, one person on my own computer, reviewing a month of bank transactions once a month.
- **Job:** When I download last month's bank CSV, I want to see where the money went and what's recurring, so I can catch overspending and forgotten subscriptions before another month passes.
- **Not for:** households sharing one budget, people who want automatic bank sync, people tracking investments.

## The bet

- **Hypothesis:** If I ship Ledger Lens, my monthly money review will take under 10 minutes, because categories learn from my corrections and most transactions arrive already categorized.
- **Signal:** the share of an import's transactions categorized without me setting them by hand, and the minutes from an import to "review done".
- **Command:** `bun run stats` prints, one per line: `imports: <n>`, `last import: <file name> (<n> transactions)`, `auto-categorized (last import): <a> of <n> (<p>%)`, `auto-categorized (last 3 imports): <a> of <n> (<p>%)`, `reviews done: <n>`, `last review: <m> min`, `median review (last 3): <m> min`. With no data it prints zeros and `none`. Phase 1 builds this command.
- **Threshold:** on the third import, at least 80% auto-categorized, and that review takes under 10 minutes.
- **Window:** three monthly imports. Back-filling the last three months of CSVs lets this be judged within one week of the release.
- **Wrong if:** after three imports I still set more than 20% of transactions by hand, or a review still takes 30 minutes or more.

## Outcome

- I drop in any of my bank's monthly CSVs and see every transaction, without creating duplicates.
- Each merchant gets corrected once; after that its transactions arrive categorized.
- I see this month against last month, per category.
- I see a list of recurring charges, including the ones I forgot.
- I mark a review done and the app knows how long it took.

## Invariants

- My financial data never leaves my machine: no outbound network calls, the app only listens on this computer.
- Importing the same CSV twice never creates duplicates.
- Amounts are exact: totals never show floating point rounding errors.
- Nothing I imported is deleted without my asking.

## Acceptance

- [ ] Importing the last three months of a real bank export, one file per month, shows every transaction once, and re-importing any of them adds none.
- [ ] Setting a category on one transaction categorizes every transaction from that merchant, and later imports apply it automatically.
- [ ] The month view shows each category's total for the selected month and the previous month, and the difference, to the cent.
- [ ] A charge from the same merchant with a similar amount in consecutive months appears in the recurring list; varying grocery spending does not.
- [ ] `bun run stats` shows the auto-categorized share and review minutes for the imports done.
- [ ] One command runs every test, and CI runs it on every pull request.

## Phases

The factory files one phase at a time. Each phase leaves the product working.

### Phase 1: Import, categorize by merchant, see totals

- **Proves:** the core loop works: a bank CSV goes in, one correction categorizes a whole merchant, and the month adds up exactly.
- **Outcome:** I start the app, import one CSV with date, description and amount columns, see the transactions in a table, set a category on one and watch every transaction from that merchant take it, and see a total per category for the month. It's all still there after a restart.
- **Acceptance:**
  - [ ] The app starts with one command and I can import a CSV, set a category on one transaction, see every transaction from the same merchant take that category, and see per-category totals for the month, start to finish; it survives a restart.
  - [ ] Importing the same file a second time adds no transactions and says so.
  - [ ] Totals are exact to the cent: amounts like 0.10 and 0.20 sum to 0.30.
  - [ ] `bun run stats` exists and prints the format in "The bet", with zeros and `none` when there is no data.
  - [ ] One command runs every test, and CI runs it on every pull request.
- **Before Phase 2 is filed:** Phase 1 is merged, and importing one real month of my bank's export (headers renamed by hand if needed) shows category totals that add up to the statement's total for that month.

### Phase 2: Any bank's CSV, overlapping exports

- **Proves:** real exports from different banks import cleanly, and overlapping date ranges never duplicate.
- **Outcome:** when a CSV's columns aren't recognized, I map them once (date, description, amount, or separate debit and credit columns, and the date format); the next file with the same columns imports without asking. A file that overlaps an earlier import adds only the new transactions.
- **Acceptance:**
  - [ ] A CSV with different headers asks me to map columns, and a second file with the same headers imports with no mapping step.
  - [ ] A bank format with separate debit and credit columns imports with the right signs.
  - [ ] Importing two files whose date ranges overlap by a week leaves each transaction in the overlap once, and the import says how many were new and how many were already there.
- **Before Phase 3 is filed:** Phase 2 is merged, and the last three months of my real exports import with no duplicates.

### Phase 3: Categories that learn

- **Proves:** a correction made once applies on its own from then on, and the bet's auto-categorized number becomes meaningful.
- **Outcome:** new imports arrive categorized by the rules I've taught; I can see the list of rules, change one, or delete one.
- **Acceptance:**
  - [ ] After I set a category for a merchant in one import, the next import's transactions from that merchant arrive with that category and count as auto-categorized.
  - [ ] A rule list shows each merchant pattern and its category; editing or deleting a rule is reflected in the list and in future imports.
  - [ ] `bun run stats` counts a transaction as auto-categorized only when I didn't set it by hand.
- **Before Phase 4 is filed:** Phase 3 is merged, and, starting from an empty data folder, importing two back-filled months in order (correcting the first) makes `bun run stats` show a higher auto-categorized share for the second import than for the first.

### Phase 4: The monthly review

- **Proves:** the review itself fits in a few minutes: comparison, recurring charges and a "done" in one place.
- **Outcome:** I pick a month and see each category against the previous month, the recurring charges list, and a "Review done" button that records how long the review took.
- **Acceptance:**
  - [ ] The month view lists each category with this month, last month and the difference, to the cent, and totals that match the transaction table.
  - [ ] A merchant charged once a month for three months at amounts within 5% of each other is listed as recurring with its typical amount and last charge date; a merchant with several varying charges a month is not.
  - [ ] Pressing "Review done" records the minutes since that month's import, and `bun run stats` shows them.
- **Before the release is judged:** Phase 4 is merged, and the three back-filled months have each been imported and reviewed, so `bun run stats` shows the numbers the bet is judged on.

## Non-goals

- Connecting to a bank, user accounts, or cloud sync.
- Investment tracking.
- Budgets with warnings (later).
- A year summary export for taxes (later).
- Multiple currencies or conversion.
- More than one user or a shared household view.
- Splitting one transaction across categories, or one-off exceptions to a merchant's rule.

## Open questions

- [ ] Confirm: Phase 1 accepts only a CSV with headers named Date, Description and Amount, dates as YYYY-MM-DD or MM/DD/YYYY; column mapping waits for Phase 2.
- [ ] Confirm: a negative amount is money out, a positive one money in; totals are signed sums.
- [ ] Confirm: "same merchant" means the description upper-cased, with digits and punctuation other than `*` removed and whitespace collapsed. Settle by checking it against three months of real exports.
- [ ] Confirm: setting a category on one transaction changes it for every transaction from that merchant, past and future; no per-transaction exceptions this release.
- [ ] Confirm: categories are free text I type (existing names suggested), not a fixed list.
- [ ] Confirm: "auto-categorized" means the category came from a rule (at import or from a correction to another transaction of the same merchant) and I never set that transaction by hand; uncategorized transactions count as not auto-categorized.
- [ ] Confirm: review minutes run from the import of a month to pressing "Review done" for it.
- [ ] Confirm: the month shown by default is the latest month in the data, compared with the month before it.
- [ ] Confirm: recurring means at most one charge a month from a merchant, in at least two consecutive months, with amounts within 5% of each other.
- [ ] Confirm: one currency, shown with two decimals and a `$` sign.
- [ ] Confirm: the threshold is judged on the third import (the first two train the rules), not averaged over all three.
- [x] Confirmed: the owner login is `coleam00`.
- [ ] Does my bank's export include a stable transaction ID? If yes, duplicate detection should use it. Settle by opening one export.
