import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { istDateTimeShort } from "@/lib/format";
import { fieldLabel, type Change } from "@/lib/sheetDiff";

export const REQUEST_INCLUDE = {
  requestedBy: { select: { name: true } },
  decidedBy: { select: { name: true } },
  entry: {
    select: {
      id: true,
      businessDate: true,
      shift: true,
      product: true,
      employee: { select: { name: true } },
    },
  },
} satisfies Prisma.ChangeRequestInclude;

export type RequestRow = Prisma.ChangeRequestGetPayload<{ include: typeof REQUEST_INCLUDE }>;

const STATUS = {
  PENDING: { label: "Waiting", cls: "text-amber-700 dark:text-amber-300" },
  APPROVED: { label: "Accepted", cls: "text-emerald-600 dark:text-emerald-400" },
  DECLINED: { label: "Declined", cls: "text-red-600 dark:text-red-400" },
  EXPIRED: { label: "Expired — the sheet changed", cls: "text-muted" },
} as const;

/** One change request: what, why, who asked and who decided. `official` holds
 *  the CRIS reading for a changed meter field, where there is one. */
export default function RequestCard({
  request: r,
  base,
  official = {},
  children,
}: {
  request: RequestRow;
  base: "/admin" | "/manager";
  official?: Record<string, number>;
  children?: React.ReactNode;
}) {
  const changes = r.changes as unknown as Change[];
  const st = STATUS[r.status];
  return (
    <article
      className="rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border"
      data-request={r.id}
      data-status={r.status}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Link href={`${base}/entries/${r.entry.id}`} className="font-semibold text-accent hover:underline">
          {r.entry.businessDate.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            timeZone: "UTC",
          })}{" "}
          · {r.entry.shift === "MORNING" ? "Morning" : "Evening"} · {r.entry.employee.name} ·{" "}
          {r.entry.product}
        </Link>
        <span className={"text-xs font-semibold " + st.cls}>{st.label}</span>
      </div>
      <p className="mt-1 text-sm text-foreground">“{r.reason}”</p>
      <p className="text-xs text-muted">
        Asked by {r.requestedBy.name}, {istDateTimeShort(r.requestedAt)}
        {r.decidedBy && r.decidedAt && (
          <>
            {" "}
            · {st.label.toLowerCase()} by {r.decidedBy.name}, {istDateTimeShort(r.decidedAt)}
          </>
        )}
      </p>
      {r.decisionNote && <p className="mt-1 text-sm text-muted">Note: {r.decisionNote}</p>}
      <ul className="mt-2 space-y-1 text-sm">
        {changes.map((c) => (
          <li key={c.field} className={c.field === "shortExcess" ? "font-semibold" : ""}>
            <span className="text-muted">{fieldLabel(c.field)}:</span>{" "}
            <span className="tabular-nums">
              {c.oldValue} → {c.newValue}
            </span>
            {official[c.field] !== undefined && (
              <span className="ml-1 text-xs text-muted">(CRIS says {official[c.field]})</span>
            )}
          </li>
        ))}
      </ul>
      {children}
    </article>
  );
}
