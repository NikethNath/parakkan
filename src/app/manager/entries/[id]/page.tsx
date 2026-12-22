import Link from "next/link";
import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { dayLabel, inr, isoDate, istDateTime, toNum } from "@/lib/format";
import { isOwnSheet } from "@/lib/cashCheck";
import { WITH_LINES } from "@/lib/entryEdit";
import { figuresInitial } from "@/lib/entryForm";
import { asManagerSees } from "@/lib/managerView";
import DailyEntryForm from "@/components/DailyEntryForm";
import CashVerifiedToggle from "@/components/CashVerifiedToggle";
import RequestCard, { REQUEST_INCLUDE } from "@/components/RequestCard";
import SheetHistory, { HISTORY_INCLUDE } from "@/components/SheetHistory";

/** The employee's whole sheet. Edits here become a request; until an admin
 *  decides, only this area shows them. */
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
      requests: { orderBy: { id: "desc" }, include: REQUEST_INCLUDE },
      audits: { orderBy: { id: "desc" }, include: HISTORY_INCLUDE },
    },
  });
  if (!entry) notFound();

  const employees = await prisma.user.findMany({
    where: { role: "EMPLOYEE", archivedAt: null, OR: [{ active: true }, { id: entry.employeeId }] },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const { figures, totals, pending, baseKey } = asManagerSees(entry);
  const own = isOwnSheet(entry, user.uid);

  return (
    <>
      <Link href="/manager" className="text-sm text-accent hover:underline">
        ← Back to submissions
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border">
        <div>
        <h1 className="text-lg font-bold text-foreground">
          {entry.employee.name}
          {entry.partner && <span className="font-medium text-muted"> + {entry.partner.name}</span>}
        </h1>
        <p className="text-sm text-muted">
          {dayLabel(isoDate(entry.businessDate))} · {entry.shift === "MORNING" ? "Morning" : "Evening"}{" "}
          · {entry.product}
        </p>
        <p className="mt-0.5 text-xs text-faint">
          Submitted {istDateTime(entry.submittedAt)} IST
          {entry.verifiedAt &&
            ` · cash verified ${istDateTime(entry.verifiedAt)} IST${entry.verifiedBy ? ` by ${entry.verifiedBy.name}` : ""}`}
        </p>
        </div>
        {own ? (
          <p className="text-xs text-muted">You worked on this sheet, so an admin verifies it.</p>
        ) : (
          <CashVerifiedToggle id={entry.id} verified={entry.status === "VERIFIED"} />
        )}
      </header>

      {pending && (
        <p
          className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-300 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30"
          data-testid="pending-note"
        >
          The sheet below includes your change, which is waiting for an admin. Only you see it this
          way: the real sheet still says short/excess {inr(toNum(entry.shortExcess))}, not{" "}
          {inr(totals.shortExcess)}.
        </p>
      )}
      {entry.requests.map((r) => (
        <RequestCard key={r.id} request={r} base="/manager" />
      ))}
      <SheetHistory audits={entry.audits} />

      <DailyEntryForm
        // Start afresh when the sheet or the waiting request changes.
        key={pending ? `request-${pending.id}` : baseKey}
        mode="edit"
        admin
        startLocked
        readOnly={pending !== null}
        requestChange={{ baseKey }}
        entryId={id}
        initial={figuresInitial(figures)}
        redirectTo={`/manager/entries/${id}`}
        employees={employees}
      />
    </>
  );
}
