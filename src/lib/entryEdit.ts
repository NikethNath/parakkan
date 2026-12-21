import { z } from "zod";
import { Prisma, type User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { computeEntry, entryInputSchema, SHIFTS, type EntryComputed } from "@/lib/calc";
import { FUTURE_DATE_ERROR, isFutureBusinessDate } from "@/lib/businessDate";
import { isoDate, toNum } from "@/lib/format";
import { syncAttendanceForUpdate } from "@/lib/attendance";
import { diffSheet, type Change, type SheetFigures } from "@/lib/sheetDiff";

/**
 * The one way a filed sheet's figures are replaced. A staff member's own fix,
 * an admin's edit and an approved manager request all come through here, so
 * they share the same validation, the same calc and the same audit trail.
 */

const metaSchema = z.object({
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  shift: z.enum(SHIFTS),
  partnerId: z.number().int().positive().nullable().optional(),
  // Reassign the sheet to another staff member (it was filed under the wrong
  // name — e.g. someone else's session was still open on the phone).
  employeeId: z.number().int().positive().optional(),
});

const toDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

export const WITH_LINES = {
  oilLines: { orderBy: { id: "asc" } },
  expenseLines: { orderBy: { id: "asc" } },
  salaryLines: { orderBy: { id: "asc" } },
  creditLines: { orderBy: { id: "asc" } },
} satisfies Prisma.DailyEntryInclude;

export type EntryWithLines = Prisma.DailyEntryGetPayload<{ include: typeof WITH_LINES }>;

export function figuresOf(e: EntryWithLines): SheetFigures {
  return {
    businessDate: isoDate(e.businessDate),
    shift: e.shift,
    employeeId: e.employeeId,
    partnerId: e.partnerId,
    product: e.product,
    rate: toNum(e.rate),
    n1Open: toNum(e.n1Open),
    n1Close: toNum(e.n1Close),
    n2Open: toNum(e.n2Open),
    n2Close: toNum(e.n2Close),
    testLitres: toNum(e.testLitres),
    q2000: e.q2000,
    q500: e.q500,
    q200: e.q200,
    q100: e.q100,
    q50: e.q50,
    q20: e.q20,
    q10: e.q10,
    q5: e.q5,
    coins: toNum(e.coins),
    gpay: toNum(e.gpay),
    pos: toNum(e.pos),
    hppay: toNum(e.hppay),
    oilLines: e.oilLines.map((l) => ({ name: l.name, amount: toNum(l.amount) })),
    expenseLines: e.expenseLines.map((l) => ({ description: l.description, amount: toNum(l.amount) })),
    salaryLines: e.salaryLines.map((l) => ({ description: l.description, amount: toNum(l.amount) })),
    creditLines: e.creditLines.map((l) => ({ customer: l.customer, amount: toNum(l.amount) })),
  };
}

export type PreparedEdit = { after: SheetFigures; computed: EntryComputed; changes: Change[] };
export type EditError = {
  ok: false;
  status: number;
  error: string;
  issues?: { path: string; message: string }[];
};

/**
 * Validates a proposed sheet against the stored one and works out what changes.
 * `full` allows moving the sheet to another day or person; without it both stay
 * as they are, because those moves have cross-month payroll impact.
 */
export async function prepareEdit(
  existing: EntryWithLines,
  body: unknown,
  { full }: { full: boolean },
): Promise<({ ok: true } & PreparedEdit) | EditError> {
  const meta = metaSchema.safeParse(body);
  const entry = entryInputSchema.safeParse(body);
  if (!meta.success || !entry.success) {
    const issues = [
      ...(meta.success ? [] : meta.error.issues),
      ...(entry.success ? [] : entry.error.issues),
    ].map((i) => ({ path: i.path.join("."), message: i.message }));
    return { ok: false, status: 400, error: "Validation failed", issues };
  }

  const before = figuresOf(existing);
  const businessDate = full ? meta.data.businessDate : before.businessDate;
  // A sheet may never be *moved* to a future day. One that is already mis-dated
  // ahead of today stays editable, so its date can always be dragged back.
  if (isFutureBusinessDate(businessDate) && businessDate !== before.businessDate) {
    return { ok: false, status: 400, error: FUTURE_DATE_ERROR };
  }

  // Everything keyed off the owner (short/excess, attendance, their history)
  // follows this automatically.
  const employeeId = full ? (meta.data.employeeId ?? before.employeeId) : before.employeeId;
  if (employeeId !== before.employeeId) {
    const target = await prisma.user.findFirst({
      where: { id: employeeId, role: "EMPLOYEE", archivedAt: null },
      select: { id: true },
    });
    if (!target) return { ok: false, status: 400, error: "Unknown staff member." };
  }

  // Optional partner (second person on the DU). Employees may set/clear it too.
  const partnerId = meta.data.partnerId ?? null;
  if (partnerId != null) {
    if (partnerId === employeeId) {
      return { ok: false, status: 400, error: "Partner can't be the same person." };
    }
    const p = await prisma.user.findFirst({
      where: { id: partnerId, role: "EMPLOYEE" },
      select: { id: true },
    });
    if (!p) return { ok: false, status: 400, error: "Unknown partner." };
  }

  const after: SheetFigures = {
    ...entry.data,
    businessDate,
    shift: meta.data.shift,
    employeeId,
    partnerId,
  };
  const computed = computeEntry(entry.data);

  const ids = [before.employeeId, employeeId, before.partnerId, partnerId].filter(
    (x): x is number => x != null,
  );
  const names = Object.fromEntries(
    (
      await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })
    ).map((u) => [u.id, u.name] as const),
  );
  const changes = diffSheet(
    before,
    after,
    {
      cashTotal: toNum(existing.cashTotal),
      oilTotal: toNum(existing.oilTotal),
      expensesTotal: toNum(existing.expensesTotal),
      salaryTotal: toNum(existing.salaryTotal),
      creditTotal: toNum(existing.creditTotal),
      fuelExpected: toNum(existing.fuelExpected),
      shortExcess: toNum(existing.shortExcess),
    },
    computed,
    names,
  );
  return { ok: true, after, computed, changes };
}

/** Writes a prepared edit and logs every change. Leaves the verified state
 *  alone. Throws P2025 if the sheet was saved or verified in the meantime. */
export async function commitEdit(
  tx: Prisma.TransactionClient,
  existing: EntryWithLines,
  { after, computed: c, changes }: PreparedEdit,
  { userId, requestId }: { userId: User["id"]; requestId?: number },
): Promise<void> {
  const id = existing.id;
  const { businessDate, oilLines, expenseLines, salaryLines, creditLines, ...fields } = after;

  await tx.oilLine.deleteMany({ where: { entryId: id } });
  await tx.expenseLine.deleteMany({ where: { entryId: id } });
  await tx.salaryLine.deleteMany({ where: { entryId: id } });
  await tx.creditLine.deleteMany({ where: { entryId: id } });

  await tx.dailyEntry.update({
    // The timestamp makes this a no-go if anything touched the sheet since it
    // was read: a staff save must not slip in behind a "verified" tick.
    where: { id, updatedAt: existing.updatedAt },
    data: {
      ...fields,
      businessDate: toDate(businessDate),
      cashTotal: c.cashTotal,
      oilTotal: c.oilTotal,
      expensesTotal: c.expensesTotal,
      salaryTotal: c.salaryTotal,
      creditTotal: c.creditTotal,
      grossLitres: c.grossLitres,
      netSalableLitres: c.netSalableLitres,
      fuelExpected: c.fuelExpected,
      shortExcess: c.shortExcess,
      // qty/unitPrice retired — staff now type the amount directly
      oilLines: { create: oilLines.map((l) => ({ ...l, qty: 0, unitPrice: 0 })) },
      expenseLines: { create: expenseLines },
      salaryLines: { create: salaryLines },
      creditLines: { create: creditLines },
    },
  });

  if (changes.length > 0) {
    await tx.entryAudit.createMany({
      data: changes.map((a) => ({ entryId: id, changedById: userId, requestId, ...a })),
    });
  }

  // Recompute attendance for everyone this change could touch: the employee
  // and any partner, on both the new and the previous day/shift (so a moved
  // date, a moved shift, or a swapped/removed partner all self-correct).
  await syncAttendanceForUpdate(
    tx,
    {
      employeeId: existing.employeeId,
      partnerId: existing.partnerId,
      date: existing.businessDate,
      shift: existing.shift,
    },
    {
      employeeId: after.employeeId,
      partnerId: after.partnerId,
      date: toDate(businessDate),
      shift: after.shift,
    },
  );
}

/** Turns a failed save into something the person can act on. */
export function editFailure(err: unknown): { status: number; error: string } {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002")
      return {
        status: 409,
        error:
          "That staff member already has a sheet for this date, shift and product — " +
          "delete or re-date one of them first.",
      };
    if (err.code === "P2025")
      return {
        status: 409,
        error: "This sheet was changed or verified by someone else just now. Reload it and try again.",
      };
  }
  console.error("Failed to update entry", err);
  return { status: 500, error: "Could not save changes" };
}
