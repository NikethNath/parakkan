import { requireManager } from "@/lib/auth";
import AttendanceReport from "@/components/AttendanceReport";

export default async function ManagerAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  await requireManager();
  const sp = await searchParams;
  return <AttendanceReport from={sp.from} to={sp.to} />;
}
