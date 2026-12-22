import type { Prisma } from "@prisma/client";

/** Nobody checks cash on a sheet they had a hand in. */
export const isOwnSheet = (
  e: { employeeId: number; partnerId: number | null; enteredById: number | null },
  uid: number,
): boolean => e.employeeId === uid || e.partnerId === uid || e.enteredById === uid;

/** Reads a sheet and holds it, so its cash can't change while it's checked. */
export async function lockEntry(tx: Prisma.TransactionClient, id: number) {
  await tx.$queryRaw`SELECT "id" FROM "DailyEntry" WHERE "id" = ${id} FOR UPDATE`;
  return tx.dailyEntry.findUnique({ where: { id } });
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
