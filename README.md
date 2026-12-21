# Parakkan Petroleum — Fuel Outlet Accounting & Reconciliation

A full-stack web app that runs the daily accounting of a real HPCL (Hindustan
Petroleum) fuel outlet in Kerala, India — **in production, used every day by the
outlet's staff and management**.

It replaced a paper "Daily Collection Sheet" that pump attendants filled in by
hand at the end of every shift. Arithmetic mistakes on that sheet directly
changed people's salaries (shortages are deducted, excesses added), so errors
cost money and trust. Now staff type only what they actually measure — meter
readings and cash counted — and everything else is computed, cross-checked
against the oil company's official records and the bank statement, and audited.

![Next.js](https://img.shields.io/badge/Next.js%2015-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React%2019-087EA4?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS%204-06B6D4?logo=tailwindcss&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![Tested with Vitest](https://img.shields.io/badge/Tested%20with-Vitest-6E9F18?logo=vitest&logoColor=white)

<!-- HERO SHOT: admin dashboard on desktop with a date range selected and the
     submissions table visible. Use seeded/demo data — never real figures. -->
![Admin dashboard](docs/screenshots/admin-dashboard.png)

---

## What it does

**For pump attendants (mobile-first, installable PWA):**

- A digital shift sheet that mirrors the old paper layout — nozzle opening/closing
  totalizer readings, test litres, a currency-note denomination counter, GPay,
  card (POS), HP Pay, credit (khata) customers, 2T oil sales, and shift expenses.
  HP Pay counts toward the till like GPay and POS and has its own column on the
  Summary; there's no bank statement to match it against, so it isn't reconciled.
- Live math as they type: gross/net litres, expected amount at today's rate, and
  the **short / excess** figure — before they hit submit.
- A partner option when two attendants share a dispensing unit: the short/excess
  is split 50/50 and attendance is marked for both.
- Submitting a sheet auto-marks attendance for that shift.

**For the manager:**

- Sees every sheet in full and can edit it, but the edit goes to an admin as a
  request. Until it is accepted, only the manager's own screens and totals show it.
- Counts the cash for each sheet and can verify it only if the count agrees with
  the sheet. A count can be entered once; a mismatch is settled by the staff member
  correcting their own sheet, or by an accepted request.
- Can add employees, but not edit or remove accounts. Salary, bank, and CRIS
  comparisons are not shown.

**For the owner/admin:**

- A dashboard of all submissions with date-range filtering, verification status,
  and a "needs cash verification" queue.
- Open any sheet, recount the cash, and **edit any value — every change is
  recorded in an immutable audit trail** alongside the employee's original figures.
- **Change requests** — a manager's proposed corrections, each with old → new
  values, the reason and the effect on short/excess, to accept or decline.
  Deleting a sheet needs a reason and keeps a full copy with its history.
- **CRIS reconciliation** — a headless-browser worker logs into HPCL's dealer
  portal on an hourly schedule, downloads the official Daily Sales and
  Transaction reports, and compares official per-pump totalizer readings and
  sale litres against what staff entered. Disagreements are flagged to 0.1 L,
  and a flagged meter reading gets a one-click **"Fix → CRIS"** button that
  replaces it with the official value, recomputes the sheet, and logs the change.
  When a repairman tests a dispenser by pumping fuel through it without
  authorising the test on the computer, CRIS books those litres as sold; the
  day's **maintenance test** is recorded next to CRIS's figure (never written
  into it, so a re-fetch can't wipe it) and taken off before comparing.
- **Money-received reconciliation** — one import takes the Paytm for Business
  transaction report, the bank's statement export, or both at once (each file is
  recognised by its contents). The report splits a day into GPay and POS; the
  statement supplies PhonePe money from the old QR, which Paytm never sees. A
  day's GPay is the two added together, and both are matched against the daily
  sheets with gaps flagged.
- **GPay by DU** — each dispenser has its own Paytm QR (the report's `POS_ID`:
  DU1, DU2, DU3), so the import also keeps UPI per QR per day. Each DU's two
  nozzles are bound once by a meter reading and followed through the sheets
  from there, which says who worked which DU; the morning and evening staff's
  GPay together is then checked against that DU's QR for the day. A gap flags
  the pair, and an equal-and-opposite gap on another DU is called out as money
  written on the wrong DU's sheet. Card swipes stay a whole-day check.
- **Midday handover check** — a morning closing and the evening opening after
  it are one reading of one dial, so they must agree. When they don't, the Meter
  tab flags it, says how many litres the day is out by, and names the sheet that
  was most likely typed wrong — worked out from the cash, since the mis-typed
  sheet carries a short or excess of about gap × rate while the other balances.
  One click rewrites that reading, recomputes the sheet and logs the change.
- **Month-end payroll support** — a printable per-employee short/excess
  statement (with 50/50 partner splits) that drives the salary adjustment, plus
  a salary-advance ledger and an attendance register.
- **Outlet overheads** — electricity, taxes, licence fees and the like, recorded
  against the day they belong to whenever the bill arrives. Kept strictly apart
  from till expenses: this money never passed through a shift's drawer, so it
  moves nobody's short or excess. It shows as its own itemised panel and a
  summary column for the owner and the accountant, and on its own sheet of the
  Excel export.
- Day-book style reports: monthly summary, per-employee short/excess, credit
  ledger, expense ledger, oil sales — plus dealer utilities (tank dip → litres
  chart, ASTM 3B density correction).
- **Paper document index** (admin-only) — type a document's name or a tag
  ("peso", "fire noc", "kseb") and get the physical folder it is filed in and
  where that folder sits, plus a one-click link to its scan in Google Drive.
  Only the link is stored; the scans stay in Drive. Each document can renew on
  a set date or every N months from its last renewal; the list puts the soonest
  renewal first, flags what is overdue or due within 30 days, and a "Renewed"
  button rolls the date forward.
- Staff management with activate/deactivate (temporary-staff churn is normal at
  outlets) — past records are always preserved.

---

## Screenshots

> All screenshots use seeded demo data.

| | |
|---|---|
| ![Employee shift sheet](docs/screenshots/employee-sheet.png) <br> **Employee shift sheet** — live totals and short/excess as they type <!-- capture on a phone-sized viewport --> | ![Denomination counter](docs/screenshots/denominations.png) <br> **Cash counter** — notes by denomination, totalled automatically <!-- phone viewport --> |
| ![Sheet review](docs/screenshots/entry-review.png) <br> **Admin review** — recount cash, edit with a full audit trail | ![Audit trail](docs/screenshots/audit-trail.png) <br> **Audit trail** — who changed what, from what, to what |
| ![Meter tab](docs/screenshots/meter-cris.png) <br> **Meter vs CRIS** — official totalizers in subscript, mismatches flagged red with one-click fix | ![CRIS comparison](docs/screenshots/cris-compare.png) <br> **CRIS sales reconciliation** — staff litres vs the oil company's records |
| ![Bank reconciliation](docs/screenshots/bank-reconcile.png) <br> **GPay / POS reconciliation** — bank settlements matched to daily sheets | ![Short/excess statement](docs/screenshots/salary.png) <br> **Short/excess statement** — an employee's period totals for payroll, printable |

<!-- Regenerate all of these after a visual change with `npm run screenshots`
     (scripts/screenshots.ts — seeds a throwaway DB with demo data and drives
     headless Chrome through every page; real data is never touched). -->

---

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        E["Attendant's phone<br/>(PWA)"]
        A["Admin dashboard<br/>(desktop / phone)"]
    end

    subgraph Server["Next.js 15 (App Router) — one Docker container"]
        UI["React 19 server components"]
        API["API route handlers<br/>(Zod-validated)"]
        CALC["Shared calc engine<br/>(client preview + server authority)"]
        SCRAPER["CRIS worker<br/>(Playwright, hourly cron)"]
        XLS["Statement parser<br/>(SheetJS)"]
    end

    DB[("PostgreSQL<br/>(Prisma)")]
    CRIS["HPCL CRIS<br/>dealer portal"]
    BANK["Bank statement<br/>export"]

    E --> UI
    A --> UI
    UI --> API --> CALC --> DB
    SCRAPER --> CRIS
    SCRAPER --> DB
    BANK --> XLS --> DB
```

Deployed on a small VPS with Docker Compose behind Caddy (automatic HTTPS);
pushes to `main` deploy via GitHub Actions.

## Engineering notes

The parts of this project I'm proudest of:

- **The server is the only calculator.** A single shared module
  ([src/lib/calc.ts](src/lib/calc.ts)) holds every money formula and its Zod
  schema. The browser imports it for live preview; the server re-runs it as the
  authority on submit and on every edit — client figures are never trusted.
  Nozzle readings are auto-normalized (opening/closing swaps are a real-world
  data-entry error), and the whole engine is unit-tested against hand-worked
  real sheets.
- **Every override is accountable.** Admins can change anything, but the
  employee's original values are never overwritten silently — each field change
  is a row in an append-only audit table, shown on the sheet itself. That covers
  staff correcting their own sheet and every cash-verified tick, too.
- **Reverse-engineered CRIS integration.** HPCL's dealer portal has no public
  API, enforces a single active session, and serves reports as Excel downloads.
  The Playwright worker logs in, pulls both daily reports, parses them, always
  logs out (even on failure — a leaked session locks the next login), and
  deletes the downloaded files after extraction.
- **Reconciliation with real-world mess.** GPay settlements arrive T+1 through
  an aggregator and card payments arrive as bulk batch postings, so matching
  bank credits to shift sheets is fuzzy by design, with explicit tolerances and
  human-visible flags instead of silent "corrections".
- **Built for its actual users.** Attendants use it on cheap phones at a noisy
  forecourt: big touch targets, shift pre-selected by time of day, a guard
  against touchscreen ghost-clicks double-submitting, print styles for the
  reports the owner still files on paper, and filters that survive navigation.

## Data model (summary)

`User` (roles, monthly or per-shift pay) → `DailyEntry` (one attendant, one
product, one shift; raw inputs + computed snapshot + status) → child lines
(`OilLine`, `ExpenseLine`, `SalaryLine`, `CreditLine`) and `EntryAudit` (append-only
change log). `CashCount` is the manager's one count for a sheet, `ChangeRequest` a
correction awaiting an admin, and `DeletedSheet` the kept copy of a removed sheet.
`Attendance` is auto-synced from sheets. `CrisDaily` /
`CrisPumpDaily` store the portal's official figures; `BankUpload` / `BankTxn`
store parsed statement rows and their matches. `OutletExpense` /
`OutletExpenseCategory` stand apart from all of that — the outlet's own running
costs, attached to no sheet and to no till. `DocFolder` / `Document` index the
paper files on site. Full schema:
[prisma/schema.prisma](prisma/schema.prisma).

## Running locally

Requires Node 18.18+ and Docker.

```bash
cp .env.example .env          # fill in the secrets
docker compose up -d          # local PostgreSQL
npm install
npx prisma migrate dev        # create schema
npm run db:seed               # demo admin + sample employees
npm run dev                   # http://localhost:3000
```

Seeded demo logins are printed by the seed script (see
[prisma/seed.ts](prisma/seed.ts)).

```bash
npm test                      # unit tests for the calc engine & parsers
```

Production deployment (VPS + Docker Compose + Caddy + GitHub Actions) is
documented in [DEPLOY.md](DEPLOY.md).

## Security

- Passwords hashed with bcrypt; signed session cookies (`jose`); role-guarded
  routes and API handlers. The account is re-checked on every request, so
  deactivating someone takes effect at once.
- All inputs validated server-side with Zod; all money math recomputed
  server-side.
- Portal credentials live only in environment variables / encrypted at rest —
  never in the repo. Bank statements and CRIS exports (which contain customer
  phone and vehicle numbers) are git-ignored and never leave the server.

## Stack

Next.js 15 (App Router) · React 19 · TypeScript · PostgreSQL · Prisma 6 ·
Tailwind CSS 4 · Zod · SheetJS · Playwright · Vitest · Docker · Caddy ·
GitHub Actions

---

*Built for Parakkan Petroleum. The problem, the users, and the data are real —
which is exactly what made it worth building well.*
