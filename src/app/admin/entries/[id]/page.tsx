import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { toNum, inr, istDateTime } from "@/lib/format";
import { cashMatches } from "@/lib/cashCheck";
import { WITH_LINES } from "@/lib/entryEdit";
import { formInitial } from "@/lib/entryForm";
import DailyEntryForm from "@/components/DailyEntryForm";
import { ClearCountButton } from "@/components/CashCountForm";
import RequestCard, { REQUEST_INCLUDE } from "@/components/RequestCard";
import SheetHistory, { HISTORY_INCLUDE } from "@/components/SheetHistory";
import DeleteEntryButton from "@/components/DeleteEntryButton";
import CashVerifiedToggle from "@/components/CashVerifiedToggle";
import StoredQueryLink from "@/components/StoredQueryLink";

export default async function AdminEntryDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id: idStr } = await params;
  const id = Number(idStr);
  if (!Number.isInteger(id)) notFound();

  const entry = await prisma.dailyEntry.findUnique({
    where: { id },
    include: {
      employee: { select: { name: true, username: true } },
      partner: { select: { name: true } },
      enteredBy: { select: { name: true } },
      ...WITH_LINES,
      verifiedBy: { select: { name: true } },
      audits: { orderBy: { id: "desc" }, include: HISTORY_INCLUDE },
      cashCount: { include: { countedBy: { select: { name: true } } } },
      requests: { where: { status: "PENDING" }, include: REQUEST_INCLUDE },
    },
  });
  if (!entry) notFound();

  // Everyone selectable as owner or partner — including this sheet's current
  // owner (the form filters each dropdown against the other's selection), and
  // including the current owner even if since deactivated, so an old sheet
  // still shows the right name.
  const employees = await prisma.user.findMany({
    where: {
      role: "EMPLOYEE",
      archivedAt: null,
      OR: [{ active: true }, { id: entry.employeeId }],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const count = entry.cashCount;
  const countedOff = count && !cashMatches(count.amount, entry.cashTotal);
  const firstOff = count && !cashMatches(count.amount, count.sheetCash);

  return (
    <div className="pb-4">
      <StoredQueryLink href="/admin" className="text-sm text-accent hover:underline">
        ← Back to dashboard
      </StoredQueryLink>

      <div className="mt-2 rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-foreground">
              {entry.employee.name}
              {entry.partner && (
                <span className="font-medium text-muted"> + {entry.partner.name}</span>
              )}
            </h1>
            <p className="text-sm text-muted">
              {entry.businessDate.toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}{" "}
              · {entry.shift === "MORNING" ? "Morning" : "Evening"} · {entry.product}
            </p>
            {entry.enteredBy && (
              <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
                ✍ Typed by {entry.enteredBy.name} on {entry.employee.name}&apos;s behalf
              </p>
            )}
            <p className="mt-0.5 text-xs text-faint">
              Submitted {istDateTime(entry.submittedAt)} IST
              {entry.verifiedAt
                ? ` · cash verified ${istDateTime(entry.verifiedAt)} IST${
                    entry.verifiedBy ? ` by ${entry.verifiedBy.name}` : ""
                  }`
                : ""}
            </p>
          </div>
          <CashVerifiedToggle id={entry.id} verified={entry.status === "VERIFIED"} />
        </div>
      </div>

      {count && (
        <div
          className="mt-3 rounded-xl bg-surface p-4 text-sm shadow-soft ring-1 ring-border"
          data-testid="manager-count"
        >
          <p className={countedOff ? "font-semibold text-red-600 dark:text-red-400" : "text-foreground"}>
            {count.countedBy.name} counted {inr(toNum(count.amount))}, {istDateTime(count.countedAt)}.
            The sheet says {inr(toNum(entry.cashTotal))}.
          </p>
          {firstOff && !countedOff && (
            <p className="mt-1 text-amber-700 dark:text-amber-300">
              ⚠ The sheet said {inr(toNum(count.sheetCash))} at the time. It was changed to match
              after the count — see the edit history.
            </p>
          )}
          {entry.status !== "VERIFIED" && (
            <div className="mt-2">
              <ClearCountButton id={entry.id} />
            </div>
          )}
        </div>
      )}

      {entry.requests.map((r) => (
        <div key={r.id} className="mt-3">
          <RequestCard request={r} base="/admin" />
          <Link href="/admin/requests" className="mt-1 block px-1 text-sm text-accent hover:underline">
            Accept or decline this request →
          </Link>
        </div>
      ))}

      <SheetHistory audits={entry.audits} />

      <p className="mt-3 px-1 text-xs text-muted">
        Opens in view-only mode — click <strong>Edit</strong> to change values. Edits
        recompute all totals and are logged above. Current short/excess:{" "}
        {inr(toNum(entry.shortExcess))}
      </p>

      <DailyEntryForm
        mode="edit"
        entryId={entry.id}
        initial={formInitial(entry)}
        redirectTo="/admin"
        admin
        startLocked
        employees={employees}
        deleteSlot={
          <DeleteEntryButton
            entryId={entry.id}
            label={`${entry.employee.name} · ${entry.businessDate.toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })} · ${entry.shift === "MORNING" ? "Morning" : "Evening"} · ${entry.product}`}
          />
        }
      />
    </div>
  );
}
