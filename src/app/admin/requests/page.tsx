import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toNum } from "@/lib/format";
import { MAX_PAIR_DIFF } from "@/lib/meterAlign";
import type { Change, SheetFigures } from "@/lib/sheetDiff";
import RequestCard, { REQUEST_INCLUDE, type RequestRow } from "@/components/RequestCard";
import RequestDecision from "@/components/RequestDecision";

/** CRIS records a pump's reading at the start and end of the day, so only a
 *  morning opening or an evening closing has an official figure to show. */
async function officialReadings(r: RequestRow): Promise<Record<string, number>> {
  const p = r.proposed as unknown as SheetFigures;
  const side = p.shift === "MORNING" ? "Open" : "Close";
  const changed = (r.changes as unknown as Change[]).filter(
    (c) => c.field === `n1${side}` || c.field === `n2${side}`,
  );
  if (changed.length === 0) return {};
  const pumps = await prisma.crisPumpDaily.findMany({
    where: { businessDate: new Date(`${p.businessDate}T00:00:00.000Z`), product: p.product },
  });
  const values = pumps.map((x) => toNum(side === "Open" ? x.openTotalizer : x.closeTotalizer));
  const out: Record<string, number> = {};
  for (const c of changed) {
    const target = Number(c.newValue);
    const best = values.sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0];
    if (best !== undefined && Math.abs(best - target) < MAX_PAIR_DIFF) out[c.field] = best;
  }
  return out;
}

export default async function RequestsPage() {
  await requireAdmin();
  const [pending, decided] = await Promise.all([
    prisma.changeRequest.findMany({
      where: { status: "PENDING" },
      orderBy: { id: "asc" },
      include: REQUEST_INCLUDE,
    }),
    prisma.changeRequest.findMany({
      where: { status: { not: "PENDING" } },
      orderBy: { id: "desc" },
      take: 50,
      include: REQUEST_INCLUDE,
    }),
  ]);
  const official = await Promise.all(pending.map(officialReadings));
  return (
    <>
      <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-muted">
        Waiting for you ({pending.length})
      </h2>
      {pending.length === 0 && (
        <p className="px-1 text-sm text-faint">No change requests are waiting.</p>
      )}
      {pending.map((r, i) => (
        <RequestCard key={r.id} request={r} base="/admin" official={official[i]}>
          <RequestDecision id={r.id} />
        </RequestCard>
      ))}
      {decided.length > 0 && (
        <>
          <h2 className="px-1 pt-2 text-sm font-semibold uppercase tracking-wide text-muted">
            Earlier requests
          </h2>
          {decided.map((r) => (
            <RequestCard key={r.id} request={r} base="/admin" />
          ))}
        </>
      )}
    </>
  );
}
