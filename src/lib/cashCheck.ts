import type { Prisma } from "@prisma/client";
import { toNum } from "@/lib/format";

/** The manager's count and the sheet agree to the paisa. */
export const cashMatches = (counted: unknown, sheetCash: unknown): boolean =>
  Math.round(toNum(counted) * 100) === Math.round(toNum(sheetCash) * 100);

/** A manager sees a sheet's cash and short/excess only once they have committed
 *  to a count (or the sheet is settled) — otherwise the count proves nothing. */
export const cashVisibleToManager = (e: { status: string; cashCount: unknown | null }): boolean =>
  e.status === "VERIFIED" || e.cashCount != null;

/** Nobody checks cash on a sheet they had a hand in. */
export const isOwnSheet = (
  e: { employeeId: number; partnerId: number | null; enteredById: number | null },
  uid: number,
): boolean => e.employeeId === uid || e.partnerId === uid || e.enteredById === uid;

/** Reads a sheet and holds it, so its cash can't change while it's checked. */
export async function lockEntry(tx: Prisma.TransactionClient, id: number) {
  await tx.$queryRaw`SELECT "id" FROM "DailyEntry" WHERE "id" = ${id} FOR UPDATE`;
  return tx.dailyEntry.findUnique({ where: { id }, include: { cashCount: true } });
}

/** Ticks or unticks "cash verified" and logs who did it. */
export async function setVerified(
  tx: Prisma.TransactionClient,
  entryId: number,
  userId: number,
  verified: boolean,
): Promise<void> {
  await tx.dailyEntry.update({
    where: { id: entryId },
    data: {
      status: verified ? "VERIFIED" : "SUBMITTED",
      verifiedById: verified ? userId : null,
      verifiedAt: verified ? new Date() : null,
    },
  });
  await tx.entryAudit.create({
    data: {
      entryId,
      changedById: userId,
      field: "verified",
      oldValue: verified ? "no" : "yes",
      newValue: verified ? "yes" : "no",
    },
  });
}
