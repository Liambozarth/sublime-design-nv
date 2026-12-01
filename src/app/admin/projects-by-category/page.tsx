import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACTIVE_SERVICES } from "@/content/services";
import ProjectsByCategoryClient from "@/components/admin/ProjectsByCategoryClient";

export const dynamic = "force-dynamic";

/**
 * Admin landing: every Project grouped by category, with inline buttons
 * to swap the cover photo and pin the /categories hero.
 *
 * Sprint 21.6.
 */
export default async function AdminProjectsByCategoryPage() {
  await requireAdmin("/admin/projects-by-category");

  // Pull all projects + the current cover + all linked asset thumbnails
  const projects = await db.project.findMany({
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      serviceSlug: true,
      areaSlug: true,
      location: true,
      published: true,
      status: true,
      coverAssetId: true,
      updatedAt: true,
      // Admin-only fields — safe here, this page is admin-guarded.
      internalTitle: true,
      internalClient: true,
      internalAddress: true,
      assets: {
        orderBy: { position: "asc" },
        select: {
          asset: {
            select: {
              id: true,
              publicId: true,
              secureUrl: true,
              alt: true,
              title: true,
              kind: true,
              categoryHeroSlug: true,
              // Sprint 21.25: diagnostic fields so the admin UI can flag
              // "project category doesn't match asset category" and
              // "linked asset is unpublished" out loud.
              primaryServiceSlug: true,
              published: true,
            },
          },
        },
      },
    },
  });

  // Group by service slug — projects without a service go to "Unassigned"
  const grouped = new Map<string, typeof projects>();
  for (const p of projects) {
    const key = p.serviceSlug ?? "_unassigned";
    const existing = grouped.get(key) ?? [];
    existing.push(p);
    grouped.set(key, existing);
  }

  // Sorted service list — services first (in catalog order), then Unassigned
  const sortedKeys: string[] = [
    ...ACTIVE_SERVICES.filter((s) => grouped.has(s.slug)).map((s) => s.slug),
    ...(grouped.has("_unassigned") ? ["_unassigned"] : []),
  ];

  const serviceLabel = (slug: string) =>
    slug === "_unassigned"
      ? "Unassigned (no service set)"
      : ACTIVE_SERVICES.find((s) => s.slug === slug)?.shortTitle ?? slug;

  // Compact payload for the client
  const payload = sortedKeys.map((key) => ({
    serviceSlug: key === "_unassigned" ? null : key,
    label: serviceLabel(key),
    projects: (grouped.get(key) ?? []).map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      areaSlug: p.areaSlug,
      location: p.location,
      published: p.published,
      status: p.status,
      coverAssetId: p.coverAssetId,
      updatedAt: p.updatedAt.toISOString(),
      internalTitle: p.internalTitle,
      internalClient: p.internalClient,
      internalAddress: p.internalAddress,
      assets: p.assets.map((a) => ({
        id: a.asset.id,
        publicId: a.asset.publicId,
        secureUrl: a.asset.secureUrl,
        alt: a.asset.alt,
        title: a.asset.title,
        kind: a.asset.kind,
        isCategoryHero: Boolean(a.asset.categoryHeroSlug),
        primaryServiceSlug: a.asset.primaryServiceSlug,
        published: a.asset.published,
      })),
    })),
  }));

  return (
    <main className="bg-cream px-4 pb-16 pt-8 md:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mt-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl text-charcoal md:text-4xl">Projects by Category</h1>
            <p className="mt-2 text-gray-mid">
              Every project grouped by its service. Change the lead photo for a project, or pin the hero for a /categories card.
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/admin/photos"
              className="rounded-sm border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-charcoal hover:border-red hover:text-red"
            >
              ← Back to Photos
            </Link>
          </div>
        </div>

        <ProjectsByCategoryClient groups={payload} />
      </div>
    </main>
  );
}
