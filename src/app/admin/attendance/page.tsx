import { requireAdmin } from "@/lib/auth";
import AttendanceReport from "@/components/AttendanceReport";

export default async function ViewAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  return <AttendanceReport from={sp.from} to={sp.to} />;
}
