import { requireManager } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { dayBoundsUTC, dayLabel, isoDate, istToday, litres, toNum } from "@/lib/format";
import { rangeOrRecent } from "@/lib/dateRange";
import DateRangeForm from "@/components/DateRangeForm";

const fmt = (v: unknown) =>
  toNum(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The readings as staff wrote them. No CRIS figures: a manager shouldn't know
 *  which sheets the official readings would catch. */
export default async function ManagerMeter({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  await requireManager();
  const { lo, hi } = rangeOrRecent(await searchParams);
  const entries = await prisma.dailyEntry.findMany({
    where: { businessDate: { gte: dayBoundsUTC(lo).start, lt: dayBoundsUTC(hi).end } },
    orderBy: [{ businessDate: "desc" }, { shift: "asc" }, { product: "asc" }, { n1Open: "asc" }],
    select: {
      id: true,
      businessDate: true,
      shift: true,
      product: true,
      n1Open: true,
      n1Close: true,
      n2Open: true,
      n2Close: true,
      grossLitres: true,
      employee: { select: { name: true } },
    },
  });
  return (
    <>
      <DateRangeForm from={lo} to={hi} max={istToday()} />
      <section className="rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
          Meter readings · {dayLabel(lo)} – {dayLabel(hi)}
        </h2>
        {entries.length === 0 ? (
          <p className="py-6 text-center text-sm text-faint">No sheets in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr>
                  {["Date", "Shift", "Product", "Staff", "Nozzle 1", "Nozzle 2", "Litres"].map((h) => (
                    <th key={h} className="px-2 py-1.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} className="border-t border-border">
                    <td className="whitespace-nowrap px-2 py-1.5">{dayLabel(isoDate(e.businessDate))}</td>
                    <td className="px-2 py-1.5">{e.shift === "MORNING" ? "Morning" : "Evening"}</td>
                    <td className="px-2 py-1.5">{e.product}</td>
                    <td className="px-2 py-1.5">{e.employee.name}</td>
                    <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                      {fmt(e.n1Open)} → {fmt(e.n1Close)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                      {fmt(e.n2Open)} → {fmt(e.n2Close)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                      {litres(toNum(e.grossLitres))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
