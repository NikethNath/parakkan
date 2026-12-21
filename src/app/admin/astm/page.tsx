import { requireAdmin } from "@/lib/auth";
import Astm3bConverter from "@/components/Astm3bConverter";

export default async function AstmPage() {
  await requireAdmin();
  return <Astm3bConverter />;
}
