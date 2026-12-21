import { requireManager } from "@/lib/auth";
import TopBar from "@/components/TopBar";
import ManagerNav from "@/components/ManagerNav";

// The manager's area is built separately from /admin rather than hiding parts
// of it, so a figure they shouldn't see is never sent to their browser.
export default async function ManagerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireManager();
  return (
    <div className="min-h-screen bg-bg">
      <TopBar name={user.name} subtitle="Manager" home="/manager" />
      <ManagerNav />
      <main className="mx-auto max-w-4xl space-y-4 p-4">{children}</main>
    </div>
  );
}
