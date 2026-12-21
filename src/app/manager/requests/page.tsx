import { requireManager } from "@/lib/auth";
import { prisma } from "@/lib/db";
import RequestCard, { REQUEST_INCLUDE } from "@/components/RequestCard";

export default async function MyRequests() {
  const user = await requireManager();
  const requests = await prisma.changeRequest.findMany({
    where: { requestedById: user.uid },
    orderBy: { id: "desc" },
    take: 100,
    include: REQUEST_INCLUDE,
  });
  if (requests.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-faint">
        No requests yet. Open a sheet and choose “Request a change”.
      </p>
    );
  }
  return requests.map((r) => <RequestCard key={r.id} request={r} base="/manager" />);
}
