import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { idFrom } from "@/lib/documentApi";
import { commitEdit, editFailure, figuresOf, prepareEdit, WITH_LINES } from "@/lib/entryEdit";
import { sheetKey } from "@/lib/sheetDiff";

const schema = z.object({
  approve: z.boolean(),
  note: z.string().trim().max(300).optional(),
});

const DECIDED = "This request has already been decided.";

/** An admin accepts (which applies it to the sheet) or declines a request. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const id = await idFrom(ctx);
  if (!id) return NextResponse.json({ error: "Bad id" }, { status: 400 });
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const request = await prisma.changeRequest.findUnique({
    where: { id },
    include: { entry: { include: WITH_LINES } },
  });
  if (!request) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (request.status !== "PENDING") return NextResponse.json({ error: DECIDED }, { status: 409 });

  const decision = {
    decidedById: user.uid,
    decidedAt: new Date(),
    decisionNote: body.data.note || null,
  };
  // Only one decision can ever take a request out of PENDING.
  const pending = { id, status: "PENDING" as const };

  if (!body.data.approve) {
    const { count } = await prisma.changeRequest.updateMany({
      where: pending,
      data: { status: "DECLINED", ...decision },
    });
    return count === 1
      ? NextResponse.json({ ok: true, status: "DECLINED" })
      : NextResponse.json({ error: DECIDED }, { status: 409 });
  }

  if (sheetKey(figuresOf(request.entry)) !== request.baseKey) {
    await prisma.changeRequest.updateMany({ where: pending, data: { status: "EXPIRED" } });
    return NextResponse.json(
      {
        error:
          "The sheet was changed after this request was made, so the request has expired. " +
          "Nothing was applied.",
      },
      { status: 409 },
    );
  }

  const edit = await prepareEdit(request.entry, request.proposed, { full: true });
  if (!edit.ok) return NextResponse.json({ error: edit.error }, { status: edit.status });

  try {
    const applied = await prisma.$transaction(async (tx) => {
      const { count } = await tx.changeRequest.updateMany({
        where: pending,
        data: { status: "APPROVED", ...decision },
      });
      if (count !== 1) return false;
      await commitEdit(tx, request.entry, edit, { userId: user.uid, requestId: id });
      return true;
    });
    return applied
      ? NextResponse.json({ ok: true, status: "APPROVED" })
      : NextResponse.json({ error: DECIDED }, { status: 409 });
  } catch (err) {
    const f = editFailure(err);
    return NextResponse.json({ error: f.error }, { status: f.status });
  }
}
