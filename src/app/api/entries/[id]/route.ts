import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { idFrom } from "@/lib/documentApi";
import { commitEdit, editFailure, prepareEdit, WITH_LINES } from "@/lib/entryEdit";
import { syncAttendanceForEntry } from "@/lib/attendance";

type Ctx = { params: Promise<{ id: string }> };

const deleteSchema = z.object({
  reason: z.string().trim().min(3, "Say why this sheet is being deleted.").max(300),
});

/** Removes a sheet from the books, keeping a full copy of it — figures, edit
 *  history, cash count and requests — with who deleted it and why. */
export async function DELETE(req: Request, ctx: Ctx) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const id = await idFrom(ctx);
  if (!id) return NextResponse.json({ error: "Bad id" }, { status: 400 });

  const body = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json(
      { error: "Say why this sheet is being deleted (at least a few letters)." },
      { status: 400 },
    );
  }

  try {
    const found = await prisma.$transaction(async (tx) => {
      const name = { select: { name: true } } as const;
      const existing = await tx.dailyEntry.findUnique({
        where: { id },
        include: {
          ...WITH_LINES,
          employee: name,
          partner: name,
          enteredBy: name,
          verifiedBy: name,
          audits: { orderBy: { id: "asc" }, include: { changedBy: name } },
          cashCount: { include: { countedBy: name } },
          requests: { orderBy: { id: "asc" }, include: { requestedBy: name, decidedBy: name } },
        },
      });
      if (!existing) return false;
      await tx.deletedSheet.create({
        data: {
          entryId: id,
          businessDate: existing.businessDate,
          shift: existing.shift,
          product: existing.product,
          employeeName: existing.employee.name,
          reason: body.data.reason,
          // Decimals and dates become plain JSON values.
          snapshot: JSON.parse(JSON.stringify(existing)) as Prisma.InputJsonValue,
          deletedById: user.uid,
        },
      });
      // Cascades to the lines, audit trail, count and requests.
      await tx.dailyEntry.delete({ where: { id } });
      // Recompute attendance for the employee and any partner — drops the AUTO
      // mark unless another sheet still covers that day/shift (a MANUAL mark is
      // left alone).
      await syncAttendanceForEntry(tx, {
        employeeId: existing.employeeId,
        partnerId: existing.partnerId,
        date: existing.businessDate,
        shift: existing.shift,
      });
      return true;
    });
    if (!found) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("Failed to delete entry", err);
    return NextResponse.json({ error: "Could not delete submission" }, { status: 500 });
  }
}

/**
 * Edits a sheet in place. Admins can change any sheet; an employee can fix
 * their OWN figures until the cash is verified. Both are logged. Managers can't
 * edit at all — they file a request (./requests).
 */
export async function PATCH(req: Request, ctx: Ctx) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (user.role !== "ADMIN" && user.role !== "EMPLOYEE") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const id = await idFrom(ctx);
  if (!id) return NextResponse.json({ error: "Bad id" }, { status: 400 });

  const existing = await prisma.dailyEntry.findUnique({ where: { id }, include: WITH_LINES });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isAdmin = user.role === "ADMIN";
  if (!isAdmin) {
    if (existing.employeeId !== user.uid) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (existing.status === "VERIFIED") {
      return NextResponse.json(
        {
          error:
            "This sheet has been verified and can no longer be edited. Ask the admin to make changes.",
        },
        { status: 403 },
      );
    }
  }

  const edit = await prepareEdit(existing, await req.json().catch(() => null), { full: isAdmin });
  if (!edit.ok) {
    return NextResponse.json({ error: edit.error, issues: edit.issues }, { status: edit.status });
  }

  try {
    await prisma.$transaction((tx) => commitEdit(tx, existing, edit, { userId: user.uid }));
    return NextResponse.json({
      ok: true,
      id,
      shortExcess: edit.computed.shortExcess,
      changes: edit.changes.length,
    });
  } catch (err) {
    const f = editFailure(err);
    return NextResponse.json({ error: f.error }, { status: f.status });
  }
}
