import type { ChangeRequest } from "@prisma/client";
import { computeEntry } from "@/lib/calc";
import { figuresOf, type EntryWithLines } from "@/lib/entryEdit";
import { toNum } from "@/lib/format";
import { sheetKey, type SheetFigures } from "@/lib/sheetDiff";

/** Load this with any sheet passed to `asManagerSees`. */
export const PENDING_REQUESTS = {
  where: { status: "PENDING" as const },
  orderBy: { id: "desc" as const },
};

/**
 * A sheet with the manager's own waiting change laid over it. Only the
 * manager's pages use this: the stored sheet, and so every figure staff, admins
 * and the accountant see, stays as filed until an admin accepts.
 *
 * A request made before the sheet last changed can never be accepted, so it is
 * ignored here and the manager is back to the real figures.
 */
export function asManagerSees<R extends Pick<ChangeRequest, "status" | "baseKey" | "proposed">>(
  entry: EntryWithLines & { requests: R[] },
) {
  const stored = figuresOf(entry);
  const baseKey = sheetKey(stored);
  const pending = entry.requests.find((r) => r.status === "PENDING" && r.baseKey === baseKey) ?? null;
  const figures = pending ? (pending.proposed as unknown as SheetFigures) : stored;
  const totals = pending
    ? computeEntry(figures)
    : {
        cashTotal: toNum(entry.cashTotal),
        shortExcess: toNum(entry.shortExcess),
      };
  return { figures, totals, pending, baseKey };
}
