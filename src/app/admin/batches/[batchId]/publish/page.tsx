import { requireAdmin } from "@/lib/auth";
import BatchPublishClient from "@/components/admin/BatchPublishClient";

export const dynamic = "force-dynamic";

type Props = { params: { batchId: string } };

export default async function BatchPublishPage({ params }: Props) {
  await requireAdmin(`/admin/batches/${params.batchId}/publish`);

  return (
    <main className="bg-cream px-4 pb-16 pt-8 md:px-8">
      <div className="mx-auto max-w-7xl">
        <BatchPublishClient batchId={params.batchId} />
      </div>
    </main>
  );
}
