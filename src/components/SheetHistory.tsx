import type { Prisma } from "@prisma/client";
import { istDateTimeShort } from "@/lib/format";
import { fieldLabel } from "@/lib/sheetDiff";

export const HISTORY_INCLUDE = {
  changedBy: { select: { name: true } },
  request: { select: { requestedBy: { select: { name: true } } } },
} satisfies Prisma.EntryAuditInclude;

type Audit = Prisma.EntryAuditGetPayload<{ include: typeof HISTORY_INCLUDE }>;

/** Every change to a sheet since it was submitted, newest first. */
export default function SheetHistory({ audits }: { audits: Audit[] }) {
  if (audits.length === 0) return null;
  return (
    <section
      className="mt-3 rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border"
      data-testid="sheet-history"
    >
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
        Edit history ({audits.length})
      </h2>
      <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
        {audits.map((a) => (
          <li key={a.id} className="flex justify-between gap-2 text-muted">
            <span>
              <span className="font-medium text-foreground">{fieldLabel(a.field)}</span>:{" "}
              {a.oldValue} → {a.newValue}
            </span>
            <span className="text-right text-xs text-faint">
              {a.changedBy.name}
              {a.request && ` (asked by ${a.request.requestedBy.name})`} · {istDateTimeShort(a.changedAt)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
