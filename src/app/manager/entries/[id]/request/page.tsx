import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireManager } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { cashVisibleToManager } from "@/lib/cashCheck";
import { WITH_LINES } from "@/lib/entryEdit";
import { formInitial } from "@/lib/entryForm";
import DailyEntryForm from "@/components/DailyEntryForm";

export default async function RequestChange({ params }: { params: Promise<{ id: string }> }) {
  await requireManager();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const entry = await prisma.dailyEntry.findUnique({
    where: { id },
    include: { ...WITH_LINES, cashCount: true, employee: { select: { name: true } } },
  });
  if (!entry) notFound();
  // The form shows the sheet's cash, so the count has to come first.
  if (!cashVisibleToManager(entry)) redirect(`/manager/entries/${id}`);

  const employees = await prisma.user.findMany({
    where: { role: "EMPLOYEE", archivedAt: null, OR: [{ active: true }, { id: entry.employeeId }] },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return (
    <>
      <Link href={`/manager/entries/${id}`} className="text-sm text-accent hover:underline">
        ← Back to {entry.employee.name}&apos;s sheet
      </Link>
      <DailyEntryForm
        mode="edit"
        admin
        requestChange
        entryId={id}
        initial={formInitial(entry)}
        redirectTo={`/manager/entries/${id}`}
        employees={employees}
      />
    </>
  );
}
