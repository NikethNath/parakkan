import { requireManager } from "@/lib/auth";
import { prisma } from "@/lib/db";
import AddEmployee from "@/components/AddEmployee";

export default async function ManagerStaff() {
  await requireManager();
  const staff = await prisma.user.findMany({
    where: { role: "EMPLOYEE", active: true, archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, username: true, phone: true },
  });
  return (
    <>
      <AddEmployee />
      <section className="rounded-xl bg-surface p-4 shadow-soft ring-1 ring-border">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
          Employees ({staff.length})
        </h2>
        <ul className="divide-y divide-border text-sm" data-testid="employee-list">
          {staff.map((s) => (
            <li key={s.id} className="flex flex-wrap justify-between gap-x-3 py-2">
              <span className="font-medium text-foreground">{s.name}</span>
              <span className="text-muted">
                {s.username}
                {s.phone && ` · ${s.phone}`}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">
          To change or remove someone, or reset a password, ask an admin.
        </p>
      </section>
    </>
  );
}
