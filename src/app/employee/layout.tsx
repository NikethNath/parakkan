import { redirect } from "next/navigation";
import { homeFor, requireUser } from "@/lib/auth";

// Accountants and managers never file sheets — keep them out of the data-entry
// area (each page renders its own TopBar, so this layout only guards).
export default async function EmployeeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  if (user.role === "ACCOUNTANT" || user.role === "MANAGER") redirect(homeFor(user.role));
  return <>{children}</>;
}
