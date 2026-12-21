import { describe, expect, it } from "vitest";
import { computeEntry, entryInputSchema } from "./calc";
import { diffSheet, fieldLabel, sheetKey, type SheetFigures } from "./sheetDiff";

const sheet = (over: Partial<SheetFigures> = {}): SheetFigures => ({
  ...entryInputSchema.parse({ product: "MS", rate: 100, n1Open: 1000, n1Close: 1100, q500: 20 }),
  businessDate: "2026-12-01",
  shift: "MORNING",
  employeeId: 1,
  partnerId: null,
  ...over,
});
const diff = (a: SheetFigures, b: SheetFigures) =>
  diffSheet(a, b, computeEntry(a), computeEntry(b), { 1: "Asha", 2: "Binu" });

describe("diffSheet", () => {
  it("finds nothing on an identical sheet", () => {
    expect(diff(sheet(), sheet())).toEqual([]);
  });

  it("logs a cash change with the totals it moves", () => {
    expect(diff(sheet(), sheet({ q500: 19 }))).toEqual([
      { field: "q500", oldValue: "20", newValue: "19" },
      { field: "cashTotal", oldValue: "10000", newValue: "9500" },
      { field: "shortExcess", oldValue: "0", newValue: "-500" },
    ]);
  });

  it("logs a credit moved to another customer even though no total changes", () => {
    const a = sheet({ creditLines: [{ customer: "Ravi", amount: 500 }] });
    const b = sheet({ creditLines: [{ customer: "Manu", amount: 500 }] });
    expect(diff(a, b)).toEqual([
      { field: "creditLines", oldValue: "Ravi ₹500", newValue: "Manu ₹500" },
    ]);
  });

  it("ignores lines that were only re-ordered", () => {
    const x = { customer: "Ravi", amount: 500 };
    const y = { customer: "Manu", amount: 200 };
    expect(diff(sheet({ creditLines: [x, y] }), sheet({ creditLines: [y, x] }))).toEqual([]);
  });

  it("names people", () => {
    expect(diff(sheet(), sheet({ employeeId: 2, partnerId: 1 }))).toEqual([
      { field: "employee", oldValue: "Asha", newValue: "Binu" },
      { field: "partner", oldValue: "none", newValue: "Asha" },
    ]);
  });
});

describe("sheetKey", () => {
  it("is stable for the same sheet and changes with any figure", () => {
    expect(sheetKey(sheet())).toBe(sheetKey(sheet()));
    for (const over of [
      { gpay: 1 },
      { shift: "EVENING" },
      { partnerId: 2 },
      { creditLines: [{ customer: "Ravi", amount: 1 }] },
    ] as Partial<SheetFigures>[])
      expect(sheetKey(sheet(over))).not.toBe(sheetKey(sheet()));
  });
});

it("labels note counts and known fields", () => {
  expect(fieldLabel("q500")).toBe("₹500 notes");
  expect(fieldLabel("n1Close")).toBe("Nozzle 1 closing");
});
