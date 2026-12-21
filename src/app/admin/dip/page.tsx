import { requireAdmin } from "@/lib/auth";
import DipConverter from "@/components/DipConverter";

export default async function DipPage() {
  await requireAdmin();
  return <DipConverter />;
}
