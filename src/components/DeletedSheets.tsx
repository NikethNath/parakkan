import type { DeletedSheet } from "@prisma/client";
import { inr, istDateTime, toNum } from "@/lib/format";
import { fieldLabel } from "@/lib/sheetDiff";

type Snapshot = Record<string, unknown> & {
  audits?: { id: number; field: string; oldValue: string; newValue: string; changedBy: { name: string } }[];
  cashCount?: { amount: string; countedBy: { name: string } } | null;
};

const FIGURES = ["cashTotal", "gpay", "pos", "hppay", "oilTotal", "expensesTotal", "salaryTotal", "creditTotal", "fuelExpected", "shortExcess"];
const READINGS = ["n1Open", "n1Close", "n2Open", "n2Close", "testLitres"];

/** Sheets taken out of the books, with what they said and why they went. */
export default function DeletedSheets({ sheets }: { sheets: (DeletedSheet & { deletedBy: { name: string } })[] }) {
  if (sheets.length === 0) return null;
  return (
    <section className="rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border" data-testid="deleted-sheets">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
        Deleted sheets ({sheets.length})
      </h2>
      {sheets.map((d) => {
        const s = d.snapshot as unknown as Snapshot;
        return (
          <details key={d.id} className="border-t border-border py-2 text-sm">
            <summary className="cursor-pointer text-foreground">
              {d.businessDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" })}{" "}
              · {d.shift === "MORNING" ? "Morning" : "Evening"} · {d.employeeName} · {d.product}
              <span className="text-muted"> — “{d.reason}”</span>
            </summary>
            <p className="mt-1 text-xs text-muted">
              Deleted by {d.deletedBy.name}, {istDateTime(d.deletedAt)}
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3">
              {READINGS.map((f) => (
                <div key={f} className="flex justify-between gap-2">
                  <dt className="text-muted">{fieldLabel(f)}</dt>
                  <dd className="tabular-nums">{toNum(s[f])}</dd>
                </div>
              ))}
              {FIGURES.map((f) => (
                <div key={f} className="flex justify-between gap-2">
                  <dt className="text-muted">{fieldLabel(f)}</dt>
                  <dd className="tabular-nums">{inr(toNum(s[f]))}</dd>
                </div>
              ))}
            </dl>
            {s.cashCount && (
              <p className="mt-2 text-xs text-muted">
                {s.cashCount.countedBy.name} counted {inr(toNum(s.cashCount.amount))}.
              </p>
            )}
            {(s.audits ?? []).length > 0 && (
              <ul className="mt-2 text-xs text-muted">
                {s.audits!.map((a) => (
                  <li key={a.id}>
                    {fieldLabel(a.field)}: {a.oldValue} → {a.newValue} ({a.changedBy.name})
                  </li>
                ))}
              </ul>
            )}
          </details>
        );
      })}
    </section>
  );
}
