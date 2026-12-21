import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { inr, toNum, istDateTimeShort, istToday, isoDate, dayBoundsUTC, dayLabel } from "@/lib/format";
import { shortExcessLabel } from "@/lib/calc";
import { cashMatches } from "@/lib/cashCheck";
import AutoSubmitDate from "@/components/AutoSubmitDate";
import DeletedSheets from "@/components/DeletedSheets";

const isDate = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");

export default async function SubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const today = istToday();

  // The submissions list only appears once a date range is chosen; by default
  // the page shows just the "needs verification" alert below.
  const hasRange = isDate(sp.from) && isDate(sp.to);
  const fromRaw = isDate(sp.from) ? sp.from! : "";
  const toRaw = isDate(sp.to) ? sp.to! : "";
  const lo = !hasRange ? "" : fromRaw <= toRaw ? fromRaw : toRaw;
  const hi = !hasRange ? "" : fromRaw <= toRaw ? toRaw : fromRaw;

  // A sheet dated in the future can't be reached by a filter that stops at
  // today, so the pickers stretch to cover whatever actually exists. Once the
  // stray sheet is re-dated this falls back to today on its own.
  const furthest = await prisma.dailyEntry.findFirst({
    orderBy: { businessDate: "desc" },
    select: { businessDate: true },
  });
  const latestSheet = furthest ? isoDate(furthest.businessDate) : today;
  const maxDate = latestSheet > today ? latestSheet : today;

  const future = maxDate > today
    ? await prisma.dailyEntry.findMany({
        where: { businessDate: { gt: dayBoundsUTC(today).start } },
        orderBy: { businessDate: "asc" },
        include: { employee: { select: { name: true } } },
      })
    : [];

  // Global "needs verification" alert — independent of the date range.
  const unverified = await prisma.dailyEntry.findMany({
    where: { status: { not: "VERIFIED" } },
    orderBy: [{ businessDate: "desc" }, { id: "desc" }],
    take: 200,
    include: {
      employee: { select: { name: true } },
      partner: { select: { name: true } },
      cashCount: { select: { amount: true, sheetCash: true } },
    },
  });

  const entries = hasRange
    ? await prisma.dailyEntry.findMany({
        where: {
          businessDate: { gte: new Date(lo + "T00:00:00.000Z"), lt: dayBoundsUTC(hi).end },
        },
        orderBy: [{ businessDate: "desc" }, { id: "desc" }],
        include: {
      employee: { select: { name: true } },
      partner: { select: { name: true } },
      cashCount: { select: { amount: true, sheetCash: true } },
    },
      })
    : [];

  const [deleted, pendingRequests] = await Promise.all([
    hasRange
      ? prisma.deletedSheet.findMany({
          where: { businessDate: { gte: dayBoundsUTC(lo).start, lt: dayBoundsUTC(hi).end } },
          orderBy: { deletedAt: "desc" },
          include: { deletedBy: { select: { name: true } } },
        })
      : [],
    prisma.changeRequest.count({ where: { status: "PENDING" } }),
  ]);

  const totalShort = entries
    .filter((e) => toNum(e.shortExcess) < 0)
    .reduce((s, e) => s + toNum(e.shortExcess), 0);
  const totalExcess = entries
    .filter((e) => toNum(e.shortExcess) > 0)
    .reduce((s, e) => s + toNum(e.shortExcess), 0);
  const verifiedCount = entries.filter((e) => e.status === "VERIFIED").length;
  const net = totalExcess + totalShort; // totalShort is ≤ 0 → net excess if > 0, net short if < 0

  return (
    <>
      {pendingRequests > 0 && (
        <Link
          href="/admin/requests"
          className="block rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-semibold text-amber-800 shadow-soft hover:opacity-80 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
        >
          {pendingRequests} change request{pendingRequests === 1 ? "" : "s"} from the manager waiting
          for you →
        </Link>
      )}
      {future.length > 0 && (
        <section className="rounded-xl border border-red-300 bg-red-50 p-4 shadow-soft dark:border-red-500/30 dark:bg-red-500/10">
          <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold text-red-800 dark:text-red-300">
            <span aria-hidden>⚠</span>
            {future.length} sheet{future.length === 1 ? " is" : "s are"} dated in the future
          </h2>
          <p className="mb-2 text-xs text-red-700 dark:text-red-300/80">
            Almost always a typo in the date field. Open it and set the date to the day
            it was actually collected — attendance and short/excess follow the change.
          </p>
          <ul className="divide-y divide-red-200/70 dark:divide-red-500/20">
            {future.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/admin/entries/${e.id}`}
                  className="flex items-center justify-between gap-3 py-2 text-sm transition hover:opacity-75"
                >
                  <span className="text-foreground">
                    <span className="font-medium">{dayLabel(isoDate(e.businessDate))}</span> ·{" "}
                    {e.employee.name} · {e.shift.toLowerCase()} · {e.product}
                  </span>
                  <span className="font-medium text-red-700 dark:text-red-300">Fix date →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {unverified.length > 0 && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 shadow-soft dark:border-amber-500/30 dark:bg-amber-500/10">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
            <span aria-hidden>⚠</span>
            {unverified.length} submission{unverified.length === 1 ? "" : "s"} need cash verification
          </h2>
          <ul className="divide-y divide-amber-200/70 dark:divide-amber-500/20">
            {unverified.map((e) => {
              const se = toNum(e.shortExcess);
              const lbl = shortExcessLabel(se);
              return (
                <li key={e.id}>
                  <Link
                    href={`/admin/entries/${e.id}`}
                    className="flex items-center justify-between gap-3 py-2 text-sm transition hover:opacity-75"
                  >
                    <span className="text-foreground">
                      <span className="font-medium">
                        {e.businessDate.toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          timeZone: "UTC",
                        })}
                      </span>{" "}
                      · {e.shift === "MORNING" ? "Morning" : "Evening"} · {e.employee.name}
                      {e.partner ? ` + ${e.partner.name}` : ""} · {e.product}
                    </span>
                    <span className="flex flex-wrap items-center justify-end gap-2">
                      {e.cashCount && !cashMatches(e.cashCount.amount, e.cashTotal) && (
                        <span className="font-medium text-red-600 dark:text-red-400">
                          manager&apos;s count is off by{" "}
                          {inr(Math.abs(toNum(e.cashCount.amount) - toNum(e.cashTotal)))}
                        </span>
                      )}
                      {lbl !== "BALANCED" && (
                        <span
                          className={
                            "tabular-nums " +
                            (lbl === "SHORT"
                              ? "text-red-600 dark:text-red-400"
                              : "text-emerald-600 dark:text-emerald-400")
                          }
                        >
                          {lbl} {inr(Math.abs(se))}
                        </span>
                      )}
                      <span className="font-medium text-amber-700 dark:text-amber-300">Review →</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <form className="flex flex-wrap items-end gap-3 rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border print:hidden">
        <label className="text-sm">
          <span className="mb-1 block font-medium text-foreground">From</span>
          <AutoSubmitDate
            type="date"
            name="from"
            defaultValue={fromRaw}
            max={maxDate}
            className="rounded-lg border border-border px-3 py-1.5"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-foreground">To</span>
          <AutoSubmitDate
            type="date"
            name="to"
            defaultValue={toRaw}
            max={maxDate}
            className="rounded-lg border border-border px-3 py-1.5"
          />
        </label>
      </form>

      {!hasRange ? (
        <p className="px-1 text-sm text-muted">
          Pick a start and end date above to list submissions for that period.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Card label="Total excess (period)" value={inr(totalExcess)} tone="emerald" />
            <Card label="Total short (period)" value={inr(Math.abs(totalShort))} tone="red" />
            <Card
              label={net > 0 ? "Net excess (period)" : net < 0 ? "Net short (period)" : "Net (period)"}
              value={inr(Math.abs(net))}
              tone={net < 0 ? "red" : "emerald"}
            />
          </div>

          <section className="rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
                Submissions · {dayLabel(lo)} – {dayLabel(hi)}
              </h2>
              <p className="text-xs text-muted">
                {entries.length} submission{entries.length === 1 ? "" : "s"} · {verifiedCount} cash
                verified
              </p>
            </div>
            {entries.length === 0 ? (
              <p className="py-6 text-center text-sm text-faint">No submissions in this period.</p>
            ) : (
              <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Date</th>
                  <th className="px-2 py-1.5 font-medium">Shift</th>
                  <th className="px-2 py-1.5 font-medium">Employee</th>
                  <th className="px-2 py-1.5 font-medium">Product</th>
                  <th className="px-2 py-1.5 text-right font-medium">Short / Excess</th>
                  <th className="px-2 py-1.5 font-medium">Submitted (IST)</th>
                  <th className="px-2 py-1.5 text-center font-medium">Cash verified</th>
                  <th className="px-2 py-1.5"></th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => {
                  const se = toNum(e.shortExcess);
                  const lbl = shortExcessLabel(se);
                  return (
                    <tr key={e.id} className="border-t border-border hover:bg-surface-2">
                      <td className="px-2 py-1.5">
                        {e.businessDate.toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          timeZone: "UTC",
                        })}
                      </td>
                      <td className="px-2 py-1.5">
                        {e.shift === "MORNING" ? "Morning" : "Evening"}
                      </td>
                      <td className="px-2 py-1.5">
                        {e.employee.name}
                        {e.partner && <span className="text-muted"> + {e.partner.name}</span>}
                      </td>
                      <td className="px-2 py-1.5">{e.product}</td>
                      <td
                        className={
                          "px-2 py-1.5 text-right font-medium tabular-nums " +
                          (lbl === "SHORT"
                            ? "text-red-600 dark:text-red-400"
                            : lbl === "EXCESS"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-muted")
                        }
                      >
                        {lbl === "BALANCED" ? "—" : `${lbl} ${inr(Math.abs(se))}`}
                      </td>
                      <td className="px-2 py-1.5 whitespace-nowrap text-xs text-muted">
                        {istDateTimeShort(e.submittedAt)}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        {e.status === "VERIFIED" ? (
                          <span
                            title="Cash verified"
                            className="font-bold text-emerald-600 dark:text-emerald-400"
                          >
                            ✓
                          </span>
                        ) : (
                          <span title="Not yet verified" className="text-faint">
                            —
                          </span>
                        )}
                        {e.cashCount && !cashMatches(e.cashCount.amount, e.cashCount.sheetCash) && (
                          <span
                            title={`The manager counted ${inr(toNum(e.cashCount.amount))} when the sheet said ${inr(toNum(e.cashCount.sheetCash))}`}
                            className="ml-1 text-amber-600 dark:text-amber-400"
                          >
                            ⚠
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <Link
                          href={`/admin/entries/${e.id}`}
                          className="font-medium text-accent hover:underline"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
            )}
          </section>
          <DeletedSheets sheets={deleted} />
        </>
      )}
    </>
  );
}

function Card({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "emerald" | "red";
}) {
  return (
    <div className="rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border">
      <p className="text-xs text-muted">{label}</p>
      <p
        className={
          "mt-1 text-2xl font-bold " +
          (tone === "emerald" ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")
        }
      >
        {value}
      </p>
    </div>
  );
}
