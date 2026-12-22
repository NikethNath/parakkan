// What changed on a sheet, in words the audit trail and a change request can
// both show. Pure — no database — so the rules can be unit-tested.
import type { EntryComputed, EntryInputParsed, Shift } from "@/lib/calc";

/** Everything on a sheet a person can edit. */
export type SheetFigures = EntryInputParsed & {
  businessDate: string; // YYYY-MM-DD
  shift: Shift;
  employeeId: number;
  partnerId: number | null;
};

export type SheetTotals = Pick<
  EntryComputed,
  | "cashTotal"
  | "oilTotal"
  | "expensesTotal"
  | "salaryTotal"
  | "creditTotal"
  | "fuelExpected"
  | "shortExcess"
>;

export type Change = { field: string; oldValue: string; newValue: string };

export const INPUT_FIELDS = [
  "rate",
  "n1Open",
  "n1Close",
  "n2Open",
  "n2Close",
  "testLitres",
  "q2000",
  "q500",
  "q200",
  "q100",
  "q50",
  "q20",
  "q10",
  "q5",
  "coins",
  "gpay",
  "pos",
  "hppay",
] as const;

const TOTAL_FIELDS = [
  "cashTotal",
  "oilTotal",
  "expensesTotal",
  "salaryTotal",
  "creditTotal",
  "fuelExpected",
  "shortExcess",
] as const;

/** The lines as one readable value. Sorted, so re-ordering isn't a change —
 *  but swapping one customer for another at the same amount is. */
function linesText(lines: { amount: number; name?: string; description?: string; customer?: string }[]): string {
  if (lines.length === 0) return "none";
  return lines
    .map((l) => `${l.name ?? l.description ?? l.customer ?? ""} ₹${l.amount}`)
    .sort()
    .join(", ");
}

const LINE_FIELDS = ["oilLines", "expenseLines", "salaryLines", "creditLines"] as const;

/** Every difference between two states of a sheet, computed totals last.
 *  `names` turns staff ids into names for the owner and partner rows. */
export function diffSheet(
  before: SheetFigures,
  after: SheetFigures,
  totalsBefore: SheetTotals,
  totalsAfter: SheetTotals,
  names: Record<number, string> = {},
): Change[] {
  const out: Change[] = [];
  const add = (field: string, a: string | number, b: string | number) => {
    if (a !== b) out.push({ field, oldValue: String(a), newValue: String(b) });
  };
  const person = (id: number | null) => (id == null ? "none" : (names[id] ?? String(id)));

  add("businessDate", before.businessDate, after.businessDate);
  add("shift", before.shift, after.shift);
  add("product", before.product, after.product);
  if (before.employeeId !== after.employeeId)
    add("employee", person(before.employeeId), person(after.employeeId));
  if (before.partnerId !== after.partnerId)
    add("partner", person(before.partnerId), person(after.partnerId));
  for (const f of INPUT_FIELDS) add(f, before[f], after[f]);
  for (const f of LINE_FIELDS) add(f, linesText(before[f]), linesText(after[f]));
  for (const f of TOTAL_FIELDS) add(f, totalsBefore[f], totalsAfter[f]);
  return out;
}

/** Identifies one exact state of a sheet. A change request stores it, so an
 *  approval can never land on figures the manager wasn't looking at. */
export function sheetKey(f: SheetFigures): string {
  return JSON.stringify([
    f.businessDate,
    f.shift,
    f.product,
    f.employeeId,
    f.partnerId,
    ...INPUT_FIELDS.map((k) => f[k]),
    ...LINE_FIELDS.map((k) => linesText(f[k])),
  ]);
}

const LABELS: Record<string, string> = {
  businessDate: "Date",
  shift: "Shift",
  product: "Product",
  employee: "Whose sheet",
  partner: "Partner",
  rate: "Rate",
  n1Open: "Nozzle 1 opening",
  n1Close: "Nozzle 1 closing",
  n2Open: "Nozzle 2 opening",
  n2Close: "Nozzle 2 closing",
  testLitres: "Test litres",
  coins: "Coins",
  gpay: "GPay",
  pos: "POS",
  hppay: "HP Pay",
  oilLines: "Oil",
  expenseLines: "Expenses",
  salaryLines: "Salary / advances",
  creditLines: "Credit",
  cashTotal: "Cash counted",
  oilTotal: "Oil total",
  expensesTotal: "Expenses total",
  salaryTotal: "Salary total",
  creditTotal: "Credit total",
  fuelExpected: "Fuel expected",
  shortExcess: "Short / Excess",
  verified: "Cash verified",
  cashCount: "Manager's cash count",
};

export function fieldLabel(field: string): string {
  const note = /^q(\d+)$/.exec(field);
  if (note) return `₹${note[1]} notes`;
  return LABELS[field] ?? field;
}

/** Audit rows about verifying the cash rather than the sheet's figures
 *  (cashCount comes from counts managers used to enter). */
export const CHECK_FIELDS = ["verified", "cashCount"];
