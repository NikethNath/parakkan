import { describe, expect, it } from "vitest";
import { cashMatches, cashVisibleToManager, isOwnSheet } from "./cashCheck";

describe("cash check", () => {
  it("matches to the paisa", () => {
    expect(cashMatches(100.1 + 0.2, 100.3)).toBe(true);
    expect(cashMatches(100, 100.01)).toBe(false);
  });
  it("hides cash until the count is saved or the sheet is verified", () => {
    expect(cashVisibleToManager({ status: "SUBMITTED", cashCount: null })).toBe(false);
    expect(cashVisibleToManager({ status: "SUBMITTED", cashCount: { amount: 0 } })).toBe(true);
    expect(cashVisibleToManager({ status: "VERIFIED", cashCount: null })).toBe(true);
  });
  it("treats owner, partner and typist as having worked on the sheet", () => {
    const e = { employeeId: 1, partnerId: 2, enteredById: 3 };
    expect([1, 2, 3, 4].map((u) => isOwnSheet(e, u))).toEqual([true, true, true, false]);
  });
});
