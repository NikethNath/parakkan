import { describe, expect, it } from "vitest";
import { asManagerSees } from "./managerView";
import { figuresOf, type EntryWithLines } from "./entryEdit";
import { sheetKey } from "./sheetDiff";

const entry = {
  businessDate: new Date("2026-12-01T00:00:00Z"),
  shift: "MORNING",
  product: "MS",
  employeeId: 1,
  partnerId: null,
  rate: 100,
  n1Open: 1000,
  n1Close: 1100,
  q2000: 0,
  q500: 20,
  q200: 0,
  q100: 0,
  q50: 0,
  q20: 0,
  q10: 0,
  q5: 0,
  oilLines: [],
  expenseLines: [],
  salaryLines: [],
  creditLines: [],
  cashTotal: 10000,
  shortExcess: 0,
} as unknown as EntryWithLines;
const stored = figuresOf(entry);
const request = (over = {}) => ({
  status: "PENDING" as const,
  baseKey: sheetKey(stored),
  proposed: { ...stored, gpay: 500 },
  ...over,
});

describe("asManagerSees", () => {
  it("shows the sheet as filed when nothing is waiting", () => {
    const v = asManagerSees({ ...entry, requests: [] });
    expect(v.pending).toBeNull();
    expect(v.figures).toEqual(stored);
    expect(v.totals.shortExcess).toBe(0);
  });
  it("lays a waiting change over the figures and totals", () => {
    const v = asManagerSees({ ...entry, requests: [request()] });
    expect(v.figures.gpay).toBe(500);
    expect(v.totals.shortExcess).toBe(500);
  });
  it("ignores decided requests and ones made on older figures", () => {
    const requests = [request({ status: "DECLINED" }), request({ baseKey: "old" })];
    expect(asManagerSees({ ...entry, requests } as never).totals.shortExcess).toBe(0);
  });
});
