import Link from "next/link";
import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { dayLabel, inr, isoDate, istDateTime, litres, toNum } from "@/lib/format";
import { DENOMINATIONS, denomKey, shortExcessLabel } from "@/lib/calc";
import { cashMatches, cashVisibleToManager, isOwnSheet } from "@/lib/cashCheck";
import { figuresOf, WITH_LINES } from "@/lib/entryEdit";
import { sheetKey } from "@/lib/sheetDiff";
import { CashCountForm, VerifyCountButton } from "@/components/CashCountForm";
import RequestCard, { REQUEST_INCLUDE } from "@/components/RequestCard";
import SheetHistory, { HISTORY_INCLUDE } from "@/components/SheetHistory";

export default async function ManagerSheet({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireManager();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const entry = await prisma.dailyEntry.findUnique({
    where: { id },
    include: {
      ...WITH_LINES,
      employee: { select: { name: true, phone: true } },
      partner: { select: { name: true } },
      verifiedBy: { select: { name: true } },
      cashCount: true,
      requests: { orderBy: { id: "desc" }, include: REQUEST_INCLUDE },
      audits: { orderBy: { id: "desc" }, include: HISTORY_INCLUDE },
    },
  });
  if (!entry) notFound();

  const visible = cashVisibleToManager(entry);
  const verified = entry.status === "VERIFIED";
  const own = isOwnSheet(entry, user.uid);
  const count = entry.cashCount;
  const matches = count ? cashMatches(count.amount, entry.cashTotal) : false;
  const gap = count ? toNum(count.amount) - toNum(entry.cashTotal) : 0;
  const se = toNum(entry.shortExcess);
  const lbl = shortExcessLabel(se);
  // One made before the sheet last changed can't be accepted, so it doesn't
  // stop a new one.
  const key = sheetKey(figuresOf(entry));
  const pending = entry.requests.some((r) => r.status === "PENDING" && r.baseKey === key);

  return (
    <>
      <Link href="/manager" className="text-sm text-accent hover:underline">
        ← Back to submissions
      </Link>

      <header className="rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border">
        <h1 className="text-lg font-bold text-foreground">
          {entry.employee.name}
          {entry.partner && <span className="font-medium text-muted"> + {entry.partner.name}</span>}
        </h1>
        <p className="text-sm text-muted">
          {dayLabel(isoDate(entry.businessDate))} · {entry.shift === "MORNING" ? "Morning" : "Evening"}{" "}
          · {entry.product}
        </p>
        <p className="mt-0.5 text-xs text-faint">Submitted {istDateTime(entry.submittedAt)} IST</p>
      </header>

      <section
        className="space-y-3 rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border"
        data-testid="cash-check"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Cash check</h2>
        {verified ? (
          <p className="text-sm text-emerald-700 dark:text-emerald-300">
            ✓ Cash verified{entry.verifiedBy ? ` by ${entry.verifiedBy.name}` : ""}
            {entry.verifiedAt ? `, ${istDateTime(entry.verifiedAt)}` : ""}. The sheet is locked for staff.
          </p>
        ) : own ? (
          <p className="text-sm text-muted">
            You worked on this sheet, so an admin has to check its cash.
          </p>
        ) : !count ? (
          <CashCountForm id={entry.id} />
        ) : matches ? (
          <>
            <p className="text-sm text-emerald-700 dark:text-emerald-300">
              The sheet now matches your count of {inr(toNum(count.amount))}.
            </p>
            <VerifyCountButton id={entry.id} />
          </>
        ) : (
          <div className="text-sm">
            <p className="font-semibold text-red-600 dark:text-red-400">
              You counted {inr(toNum(count.amount))}. The sheet says {inr(toNum(entry.cashTotal))} —{" "}
              {inr(Math.abs(gap))} {gap < 0 ? "less than the sheet" : "more than the sheet"}.
            </p>
            <p className="mt-1 text-muted">
              Call {entry.employee.name}
              {entry.employee.phone ? ` (${entry.employee.phone})` : ""} and ask them to correct the
              sheet from their login. Once it matches your count, you can verify it here. If your own
              count was wrong, or they can&apos;t fix it, ask an admin.
            </p>
          </div>
        )}
      </section>

      <section className="rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Sheet</h2>
          {pending ? (
            <span className="text-xs text-amber-700 dark:text-amber-300">
              Change requested — waiting for an admin
            </span>
          ) : visible ? (
            <Link
              href={`/manager/entries/${entry.id}/request`}
              className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-surface-2"
            >
              Request a change
            </Link>
          ) : null}
        </div>
        <dl className="space-y-1.5 text-sm">
          <Row label="Nozzle 1 (open → close)">
            {toNum(entry.n1Open)} → {toNum(entry.n1Close)}
          </Row>
          <Row label="Nozzle 2 (open → close)">
            {toNum(entry.n2Open)} → {toNum(entry.n2Close)}
          </Row>
          <Row label="Test litres">{litres(toNum(entry.testLitres))}</Row>
          <Row label="Litres sold">{litres(toNum(entry.netSalableLitres))}</Row>
          <Row label="Rate">{inr(toNum(entry.rate))}/L</Row>
          <Row label="Fuel expected">{inr(toNum(entry.fuelExpected))}</Row>
          <Row label="GPay">{inr(toNum(entry.gpay))}</Row>
          <Row label="POS">{inr(toNum(entry.pos))}</Row>
          <Row label="HP Pay">{inr(toNum(entry.hppay))}</Row>
          <Lines title="Oil" rows={entry.oilLines.map((l) => [l.name, toNum(l.amount)])} />
          <Lines title="Expenses" rows={entry.expenseLines.map((l) => [l.description, toNum(l.amount)])} />
          <Lines title="Advances" rows={entry.salaryLines.map((l) => [l.description, toNum(l.amount)])} />
          <Lines title="Credit" rows={entry.creditLines.map((l) => [l.customer, toNum(l.amount)])} />
          {visible ? (
            <>
              {DENOMINATIONS.filter((d) => entry[denomKey(d)] > 0).map((d) => (
                <Row key={d} label={`₹${d} notes`}>
                  {entry[denomKey(d)]}
                </Row>
              ))}
              {toNum(entry.coins) > 0 && <Row label="Coins">{inr(toNum(entry.coins))}</Row>}
              <Row label="Cash on the sheet" strong>
                {inr(toNum(entry.cashTotal))}
              </Row>
              <Row label="Short / Excess" strong>
                {lbl === "BALANCED" ? "Balanced" : `${lbl} ${inr(Math.abs(se))}`}
              </Row>
            </>
          ) : (
            <Row label="Cash and short / excess">
              <span className="text-faint">Shown after you enter your count</span>
            </Row>
          )}
        </dl>
      </section>

      {entry.requests.map((r) => (
        <RequestCard key={r.id} request={r} base="/manager" />
      ))}
      {visible && <SheetHistory audits={entry.audits} />}
    </>
  );
}

function Row({ label, children, strong }: { label: string; children: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={"text-right tabular-nums text-foreground " + (strong ? "font-semibold" : "")}>
        {children}
      </dd>
    </div>
  );
}

function Lines({ title, rows }: { title: string; rows: [string, number][] }) {
  return rows.map(([name, amount], i) => (
    <Row key={`${title}${i}`} label={`${title} · ${name}`}>
      {inr(amount)}
    </Row>
  ));
}
