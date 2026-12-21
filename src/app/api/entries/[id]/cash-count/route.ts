import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { idFrom } from "@/lib/documentApi";
import { toNum } from "@/lib/format";
import { cashMatches, isOwnSheet, lockEntry, setVerified } from "@/lib/cashCheck";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  amount: z
    .number({ invalid_type_error: "Enter the cash you counted." })
    .finite()
    .min(0, "Enter the cash you counted.")
    .max(9_999_999_999, "That amount is too large."),
});

/**
 * Saves the manager's one cash count for a sheet and, if it matches, verifies
 * the sheet in the same step. If it doesn't, the sheet stays open for the staff
 * member to correct.
 */
export async function POST(req: Request, ctx: Ctx) {
  const user = await getSessionUser();
  if (!user || user.role !== "MANAGER") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const id = await idFrom(ctx);
  if (!id) return NextResponse.json({ error: "Bad id" }, { status: 400 });
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: body.error.issues[0].message }, { status: 400 });
  }

  try {
    const res = await prisma.$transaction(async (tx) => {
      const e = await lockEntry(tx, id);
      if (!e) return { status: 404, error: "Not found" };
      if (isOwnSheet(e, user.uid)) {
        return { status: 403, error: "You can't count the cash on a sheet you worked on. Ask an admin." };
      }
      if (e.status === "VERIFIED") return { status: 409, error: "This sheet is already verified." };
      if (e.cashCount) {
        return { status: 409, error: "The cash for this sheet has already been counted." };
      }
      const count = await tx.cashCount.create({
        data: { entryId: id, countedById: user.uid, amount: body.data.amount, sheetCash: e.cashTotal },
      });
      const matched = cashMatches(count.amount, e.cashTotal);
      if (matched) await setVerified(tx, id, user.uid, true);
      return { matched };
    });
    if ("error" in res) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true, matched: res.matched });
  } catch (err) {
    console.error("Failed to save cash count", err);
    return NextResponse.json({ error: "Could not save the count" }, { status: 500 });
  }
}

/** Admin only: clears a miscount so the manager can count again. Logged. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const id = await idFrom(ctx);
  if (!id) return NextResponse.json({ error: "Bad id" }, { status: 400 });
  try {
    const res = await prisma.$transaction(async (tx) => {
      const e = await lockEntry(tx, id);
      if (!e?.cashCount) return { status: 404, error: "There is no count to clear." };
      if (e.status === "VERIFIED") {
        return { status: 409, error: "This sheet is verified. Untick “Cash verified” first." };
      }
      await tx.cashCount.delete({ where: { entryId: id } });
      await tx.entryAudit.create({
        data: {
          entryId: id,
          changedById: user.uid,
          field: "cashCount",
          oldValue: String(toNum(e.cashCount.amount)),
          newValue: "cleared",
        },
      });
      return null;
    });
    if (res) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Failed to clear cash count", err);
    return NextResponse.json({ error: "Could not clear the count" }, { status: 500 });
  }
}
