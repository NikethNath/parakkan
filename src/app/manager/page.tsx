import Link from "next/link";
import { requireManager } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { dayBoundsUTC, dayLabel, inr, istDateTimeShort, istToday, toNum } from "@/lib/format";
import { shortExcessLabel } from "@/lib/calc";
import { cashMatches, cashVisibleToManager } from "@/lib/cashCheck";
import { rangeOrRecent } from "@/lib/dateRange";
import DateRangeForm from "@/components/DateRangeForm";

const include = {
  employee: { select: { name: true } },
  partner: { select: { name: true } },
  cashCount: { select: { amount: true } },
  requests: { where: { status: "PENDING" as const }, select: { id: true } },
};

const day = (d: Date) =>
  d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" });

export default async function ManagerSubmissions({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  await requireManager();
  const { lo, hi } = rangeOrRecent(await searchParams);

  const [waiting, entries] = await Promise.all([
    prisma.dailyEntry.findMany({
      where: { status: { not: "VERIFIED" } },
      orderBy: [{ businessDate: "desc" }, { id: "desc" }],
      take: 200,
      include,
    }),
    prisma.dailyEntry.findMany({
      where: { businessDate: { gte: dayBoundsUTC(lo).start, lt: dayBoundsUTC(hi).end } },
      orderBy: [{ businessDate: "desc" }, { id: "desc" }],
      include,
    }),
  ]);
  type Entry = (typeof entries)[number];

  const state = (e: Entry) => {
    if (e.status === "VERIFIED") return { text: "Verified ✓", cls: "text-emerald-600 dark:text-emerald-400" };
    if (!e.cashCount) return { text: "Count cash", cls: "text-amber-700 dark:text-amber-300" };
    return cashMatches(e.cashCount.amount, e.cashTotal)
      ? { text: "Matches now — verify", cls: "text-emerald-600 dark:text-emerald-400" }
      : { text: "Doesn't match", cls: "text-red-600 dark:text-red-400" };
  };

  return (
    <>
      {waiting.length > 0 && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 shadow-soft dark:border-amber-500/30 dark:bg-amber-500/10">
          <h2 className="mb-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
            {waiting.length} sheet{waiting.length === 1 ? "" : "s"} waiting for the cash check
          </h2>
          <ul className="divide-y divide-amber-200/70 dark:divide-amber-500/20">
            {waiting.map((e) => {
              const s = state(e);
              return (
                <li key={e.id}>
                  <Link
                    href={`/manager/entries/${e.id}`}
                    className="flex items-center justify-between gap-3 py-2 text-sm transition hover:opacity-75"
                  >
                    <span className="text-foreground">
                      <span className="font-medium">{day(e.businessDate)}</span> ·{" "}
                      {e.shift === "MORNING" ? "Morning" : "Evening"} · {e.employee.name}
                      {e.partner ? ` + ${e.partner.name}` : ""} · {e.product}
                    </span>
                    <span className={"whitespace-nowrap font-medium " + s.cls}>{s.text} →</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <DateRangeForm from={lo} to={hi} max={istToday()} />

      <section className="rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
          Submissions · {dayLabel(lo)} – {dayLabel(hi)}
        </h2>
        {entries.length === 0 ? (
          <p className="py-6 text-center text-sm text-faint">No submissions in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr>
                  {["Date", "Shift", "Employee", "Product", "Short / Excess", "Submitted (IST)", "Cash", ""].map(
                    (h) => (
                      <th key={h} className="px-2 py-1.5 font-medium">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => {
                  const se = toNum(e.shortExcess);
                  const lbl = shortExcessLabel(se);
                  const s = state(e);
                  return (
                    <tr key={e.id} className="border-t border-border hover:bg-surface-2">
                      <td className="whitespace-nowrap px-2 py-1.5">{day(e.businessDate)}</td>
                      <td className="px-2 py-1.5">{e.shift === "MORNING" ? "Morning" : "Evening"}</td>
                      <td className="px-2 py-1.5">
                        {e.employee.name}
                        {e.partner && <span className="text-muted"> + {e.partner.name}</span>}
                      </td>
                      <td className="px-2 py-1.5">{e.product}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                        {!cashVisibleToManager(e) ? (
                          <span className="text-xs text-faint">after the count</span>
                        ) : lbl === "BALANCED" ? (
                          "—"
                        ) : (
                          <span
                            className={
                              lbl === "SHORT"
                                ? "text-red-600 dark:text-red-400"
                                : "text-emerald-600 dark:text-emerald-400"
                            }
                          >
                            {lbl} {inr(Math.abs(se))}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-xs text-muted">
                        {istDateTimeShort(e.submittedAt)}
                      </td>
                      <td className={"whitespace-nowrap px-2 py-1.5 text-xs font-medium " + s.cls}>
                        {s.text}
                        {e.requests.length > 0 && (
                          <span className="block font-normal text-muted">change requested</span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <Link
                          href={`/manager/entries/${e.id}`}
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
    </>
  );
}
