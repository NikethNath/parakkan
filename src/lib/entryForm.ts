import type { DailyEntryInitial } from "@/components/DailyEntryForm";
import { figuresOf, type EntryWithLines } from "@/lib/entryEdit";

/** A stored sheet as the strings DailyEntryForm works in. */
export function formInitial(entry: EntryWithLines): DailyEntryInitial {
  const { oilLines, expenseLines, salaryLines, creditLines, employeeId, partnerId, ...f } =
    figuresOf(entry);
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
