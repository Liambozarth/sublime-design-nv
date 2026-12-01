import { requireAdmin } from "@/lib/auth";
import ProjectEditorClient from "@/components/admin/ProjectEditorClient";

export const dynamic = "force-dynamic";

type Props = { params: { id: string } };

export default async function ProjectEditorPage({ params }: Props) {
  await requireAdmin(`/admin/projects/${params.id}/edit`);

  return (
    <main className="bg-cream px-4 pb-16 pt-8 md:px-8">
      <div className="mx-auto max-w-7xl">
        <ProjectEditorClient projectId={params.id} />
      </div>
    </main>
  );
}
