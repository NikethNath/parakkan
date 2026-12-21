import type { DailyEntryInitial } from "@/components/DailyEntryForm";
import { figuresOf, type EntryWithLines } from "@/lib/entryEdit";
import type { SheetFigures } from "@/lib/sheetDiff";

/** A stored sheet as the strings DailyEntryForm works in. */
export const formInitial = (entry: EntryWithLines): DailyEntryInitial => figuresInitial(figuresOf(entry));

export function figuresInitial(figures: SheetFigures): DailyEntryInitial {
  const { oilLines, expenseLines, salaryLines, creditLines, employeeId, partnerId, ...f } = figures;
  const text = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, String(v)]));
  return {
    form: {
      ...text,
      employeeId: String(employeeId),
      partnerId: partnerId ? String(partnerId) : "NONE",
    } as DailyEntryInitial["form"],
    oil: oilLines.map((l) => ({ ...l, amount: String(l.amount) })),
    expenses: expenseLines.map((l) => ({ ...l, amount: String(l.amount) })),
    salary: salaryLines.map((l) => ({ ...l, amount: String(l.amount) })),
    credit: creditLines.map((l) => ({ ...l, amount: String(l.amount) })),
  };
}
