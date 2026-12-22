import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { idFrom } from "@/lib/documentApi";
import { isOwnSheet, lockEntry, setVerified } from "@/lib/cashCheck";

const schema = z.object({ verified: z.boolean() });

/**
 * Ticks or unticks "cash verified" — admins and managers alike. Ticking locks
 * the sheet for its staff member; every tick and untick is logged.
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

  try {
    const res = await prisma.$transaction(async (tx) => {
      const e = await lockEntry(tx, id);
      if (!e) return { status: 404, error: "Not found" };
      // Nobody vouches for cash on a sheet they had a hand in.
      if (user.role === "MANAGER" && isOwnSheet(e, user.uid)) {
        return { status: 403, error: "You worked on this sheet, so an admin has to verify it." };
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
