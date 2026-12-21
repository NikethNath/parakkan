import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import StaffManager, { type Staff } from "@/components/StaffManager";

export default async function StaffPage() {
  await requireAdmin();
  const users = await prisma.user.findMany({
    where: { archivedAt: null }, // archived ex-staff are gone from this list
    include: { createdBy: { select: { name: true, role: true } } },
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });
  const staff: Staff[] = users.map((u) => ({
    id: u.id,
    name: u.name,
    username: u.username,
    role: u.role,
    phone: u.phone,
    active: u.active,
    addedBy: u.createdBy?.role === "MANAGER" ? u.createdBy.name : null,
  }));
  return <StaffManager initialStaff={staff} />;
}
