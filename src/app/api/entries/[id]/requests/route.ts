import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { idFrom } from "@/lib/documentApi";
import { figuresOf, prepareEdit, WITH_LINES } from "@/lib/entryEdit";
import { lockEntry } from "@/lib/cashCheck";
import { sheetKey } from "@/lib/sheetDiff";

const schema = z.object({
  reason: z.string().trim().min(5).max(500),
  // The sheet as it was when the manager opened it.
  baseKey: z.string(),
});

/** A manager asks for a correction. Nothing on the sheet changes here. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user || user.role !== "MANAGER") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const id = await idFrom(ctx);
  if (!id) return NextResponse.json({ error: "Bad id" }, { status: 400 });

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Give the reason for this change (between 5 and 500 letters)." },
      { status: 400 },
    );
  }

  const entry = await prisma.dailyEntry.findUnique({
    where: { id },
    include: WITH_LINES,
  });
  if (!entry) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // Otherwise the request would quietly put back whatever changed since.
  const baseKey = sheetKey(figuresOf(entry));
  if (parsed.data.baseKey !== baseKey) {
    return NextResponse.json(
      { error: "This sheet was changed while you had it open. Reload the page and make your change again." },
      { status: 409 },
    );
  }

  const edit = await prepareEdit(entry, body, { full: true });
  if (!edit.ok) {
    return NextResponse.json({ error: edit.error, issues: edit.issues }, { status: edit.status });
  }
  if (edit.changes.length === 0) {
    return NextResponse.json({ error: "Nothing was changed." }, { status: 400 });
  }

  try {
    const res = await prisma.$transaction(async (tx) => {
      await lockEntry(tx, id); // two taps can't open two requests
      // One made against older figures can never be approved, so it gives way.
      await tx.changeRequest.updateMany({
        where: { entryId: id, status: "PENDING", baseKey: { not: baseKey } },
        data: { status: "EXPIRED" },
      });
      const open = await tx.changeRequest.findFirst({ where: { entryId: id, status: "PENDING" } });
      if (open) return null;
      return tx.changeRequest.create({
        data: {
          entryId: id,
          requestedById: user.uid,
          reason: parsed.data.reason,
          proposed: edit.after as unknown as Prisma.InputJsonValue,
          changes: edit.changes as unknown as Prisma.InputJsonValue,
          baseKey,
        },
      });
    });
    if (!res) {
      return NextResponse.json(
        { error: "This sheet already has a request waiting for an admin." },
        { status: 409 },
      );
    }
    return NextResponse.json({ ok: true, id: res.id });
  } catch (err) {
    console.error("Failed to save change request", err);
    return NextResponse.json({ error: "Could not send the request" }, { status: 500 });
  }
}
