import { describe, expect, it } from "vitest";
import { isOwnSheet } from "./cashCheck";

describe("cash check", () => {
  it("treats owner, partner and typist as having worked on the sheet", () => {
    const e = { employeeId: 1, partnerId: 2, enteredById: 3 };
    expect([1, 2, 3, 4].map((u) => isOwnSheet(e, u))).toEqual([true, true, true, false]);
  });
});
