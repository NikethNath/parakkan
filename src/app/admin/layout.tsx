import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import TopBar from "@/components/TopBar";
import AdminNav from "@/components/AdminNav";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAdmin();
  const pendingRequests = await prisma.changeRequest.count({ where: { status: "PENDING" } });
  return (
    <div className="min-h-screen bg-bg">
      <TopBar name={user.name} subtitle="Admin" home="/admin" />
      <AdminNav pendingRequests={pendingRequests} />
      <main className="mx-auto max-w-4xl space-y-4 p-4">{children}</main>
    </div>
  );
}
