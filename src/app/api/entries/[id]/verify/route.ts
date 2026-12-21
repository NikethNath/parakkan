import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { idFrom } from "@/lib/documentApi";
import { cashMatches, isOwnSheet, lockEntry, setVerified } from "@/lib/cashCheck";

const schema = z.object({ verified: z.boolean() });

/**
 * Ticks or unticks "cash verified". An admin can do either. A manager can only
 * tick, and only while their saved count equals the sheet's cash — which is how
 * a mismatch clears once the staff member corrects their sheet.
 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user || (user.role !== "ADMIN" && user.role !== "MANAGER")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const id = await idFrom(ctx);
  if (!id) return NextResponse.json({ error: "Bad id" }, { status: 400 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { verified } = parsed.data;
  const isManager = user.role === "MANAGER";
  if (isManager && !verified) {
    return NextResponse.json({ error: "Only an admin can undo a verified sheet." }, { status: 403 });
  }

  try {
    const res = await prisma.$transaction(async (tx) => {
      const e = await lockEntry(tx, id);
      if (!e) return { status: 404, error: "Not found" };
      if (isManager) {
        if (isOwnSheet(e, user.uid)) {
          return { status: 403, error: "You can't verify a sheet you worked on. Ask an admin." };
        }
        if (!e.cashCount) return { status: 400, error: "Count the cash first." };
        if (!cashMatches(e.cashCount.amount, e.cashTotal)) {
          return {
            status: 409,
            error: "The count still doesn't match the sheet, so it can't be verified.",
          };
        }
      }
      if ((e.status === "VERIFIED") !== verified) await setVerified(tx, id, user.uid, verified);
      return null;
    });
    if (res) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true, verified });
  } catch (err) {
    console.error("Failed to set cash-verified", err);
    return NextResponse.json({ error: "Could not update" }, { status: 500 });
  }
}
