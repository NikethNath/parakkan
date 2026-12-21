import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { WITH_LINES } from "@/lib/entryEdit";
import { formInitial } from "@/lib/entryForm";
import TopBar from "@/components/TopBar";
import DailyEntryForm from "@/components/DailyEntryForm";

export default async function EmployeeEditSheet({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id: idStr } = await params;
  const id = Number(idStr);
  if (!Number.isInteger(id)) notFound();

  // An employee can only open their OWN sheet.
  const entry = await prisma.dailyEntry.findFirst({
    where: { id, employeeId: user.uid },
    include: WITH_LINES,
  });
  if (!entry) notFound();
  // Once the cash is verified the employee can no longer change it.
  if (entry.status === "VERIFIED") redirect(`/employee/sheet/${id}`);

  const employees = await prisma.user.findMany({
    where: { role: "EMPLOYEE", active: true, id: { not: user.uid } },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return (
    <div className="min-h-screen bg-bg">
      <TopBar name={user.name} subtitle="Edit sheet" home="/employee" />
      <DailyEntryForm
        mode="edit"
        entryId={entry.id}
        initial={formInitial(entry)}
        admin={false}
        redirectTo={`/employee/sheet/${id}`}
        employees={employees}
      />
    </div>
  );
}
