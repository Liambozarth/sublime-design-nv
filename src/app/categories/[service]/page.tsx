import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { findService, ACTIVE_SERVICES } from "@/content/services";
import { db } from "@/lib/db";
import BreadcrumbTrail from "@/components/seo/BreadcrumbTrail";
import { buildFacetCanonical } from "@/lib/seo";
import CategoryProjectGrid from "@/components/categories/CategoryProjectGrid";

export const dynamic = "force-dynamic";
export const revalidate = 300;

type Props = { params: { service: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const service = findService(params.service);
  if (!service) return {};
  return {
    title: `${service.shortTitle} Projects | Sublime Design NV`,
    description: `Browse ${service.shortTitle.toLowerCase()} projects built by Sublime Design NV across the Las Vegas valley. Tap any project to see full-screen photos.`,
    alternates: { canonical: buildFacetCanonical(`/categories/${service.slug}`) },
    openGraph: {
      title: `${service.shortTitle} Projects | Sublime Design NV`,
      description: `Browse ${service.shortTitle.toLowerCase()} projects built across Las Vegas, Henderson, and Summerlin.`,
      url: buildFacetCanonical(`/categories/${service.slug}`),
    },
  };
}

export async function generateStaticParams() {
  return ACTIVE_SERVICES.map((s) => ({ service: s.slug }));
}

type ProjectTile = {
  id: string;
  slug: string;
  title: string;
  location: string | null;
  areaSlug: string | null;
  hero: { url: string; publicId: string; alt: string | null; width: number | null; height: number | null } | null;
  photos: Array<{
    id: string;
    publicId: string;
    secureUrl: string;
    kind: "IMAGE" | "VIDEO";
    alt: string | null;
    title: string | null;
    description: string | null;
    width: number | null;
    height: number | null;
  }>;
  photoCount: number;
};

async function loadProjectsForService(serviceSlug: string): Promise<ProjectTile[]> {
  try {
    // Pull every published project that has at least one published image
    // tagged with this service. Pattern matches /api/portfolio-grid/jobs.
    const assetWhere = {
      published: true,
      kind: "IMAGE" as const,
      OR: [
        { primaryServiceSlug: serviceSlug },
        { tags: { some: { serviceType: { slug: serviceSlug, tagType: "SERVICE" as const } } } },
      ],
    };

    const projects = await db.project.findMany({
      where: {
        published: true,
        assets: { some: { asset: assetWhere } },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 60,
      select: {
        id: true,
        slug: true,
        title: true,
        location: true,
        areaSlug: true,
        coverAssetId: true,
        assets: {
          where: { asset: assetWhere },
          orderBy: [{ position: "asc" }, { assetId: "asc" }],
          select: {
            asset: {
              select: {
                id: true,
                publicId: true,
                secureUrl: true,
                alt: true,
                title: true,
                description: true,
                kind: true,
                width: true,
                height: true,
              },
            },
          },
        },
      },
    });

    // Sprint 21.21: find the admin-pinned category hero (if any) so the
    // Project that contains it bubbles to the top of the grid. Without
    // this, the `/categories` thumbnail shows the pinned hero photo but
    // tapping into `/categories/<service>` could show the user a
    // different project first (last-updated wins) — which is the "it
    // shows the other media wall" bug Brandon hit.
    const pinnedHero = await db.asset.findFirst({
      where: {
        published: true,
        kind: "IMAGE",
        categoryHeroSlug: serviceSlug,
      },
      select: {
        id: true,
        projectLinks: {
          take: 1,
          select: { projectId: true },
        },
      },
    });
    const pinnedProjectId = pinnedHero?.projectLinks[0]?.projectId ?? null;

    const tiles: ProjectTile[] = projects
      .map((p) => {
        const photos = p.assets.map((a) => a.asset).filter((a) => a.kind === "IMAGE");
        if (photos.length === 0) return null;
        // If this project owns the admin-pinned category hero photo,
        // force that photo to be the project's hero too (overrides
        // whatever coverAssetId is).
        const heroPhoto =
          (pinnedProjectId === p.id && pinnedHero
            ? photos.find((a) => a.id === pinnedHero.id)
            : undefined) ??
          photos.find((a) => a.id === p.coverAssetId) ??
          photos[0];
        return {
          id: p.id,
          slug: p.slug,
          title: p.title,
          location: p.location,
          areaSlug: p.areaSlug,
          hero: heroPhoto
            ? {
                url: heroPhoto.secureUrl,
                publicId: heroPhoto.publicId,
                alt: heroPhoto.alt,
                width: heroPhoto.width,
                height: heroPhoto.height,
              }
            : null,
          photos: photos.map((a) => ({
            id: a.id,
            publicId: a.publicId,
            secureUrl: a.secureUrl,
            kind: a.kind,
            alt: a.alt,
            title: a.title,
            description: a.description,
            width: a.width,
            height: a.height,
          })),
          photoCount: photos.length,
        };
      })
      .filter((t): t is ProjectTile => t !== null);

    // Bubble the project that owns the pinned hero to position #1 so what
    // the user tapped on `/categories` matches what they see first here.
    if (pinnedProjectId) {
      const idx = tiles.findIndex((t) => t.id === pinnedProjectId);
      if (idx > 0) {
        const [pinned] = tiles.splice(idx, 1);
        tiles.unshift(pinned);
      }
    }

    return tiles;
  } catch {
    return [];
  }
}

/**
 * Group photos that AREN'T linked to a Project into virtual "location
 * projects" so every job on the category page gets one tile with a lead
 * photo + the rest available inside, instead of a sea of single-photo
 * tiles for the same location. Sprint 21.14.
 */
async function loadOrphanPhotoTiles(
  serviceSlug: string,
  excludeAssetIds: Set<string>,
): Promise<ProjectTile[]> {
  try {
    const assets = await db.asset.findMany({
      where: {
        published: true,
        kind: "IMAGE",
        OR: [
          { primaryServiceSlug: serviceSlug },
          { tags: { some: { serviceType: { slug: serviceSlug, tagType: "SERVICE" } } } },
        ],
      },
      orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { id: "desc" }],
      take: 300,
      select: {
        id: true,
        publicId: true,
        secureUrl: true,
        alt: true,
        title: true,
        description: true,
        kind: true,
        width: true,
        height: true,
        location: true,
        areaSlug: true,
      },
    });

    // Filter out anything already shown as a real Project.
    const loose = assets.filter((a) => !excludeAssetIds.has(a.id));

    // Group by location (fallback areaSlug, fallback "other").
    // Normalize the key so "Red Rock" and "red rock" bundle together.
    type OrphanAsset = (typeof loose)[number];
    const groups = new Map<string, { label: string; areaSlug: string | null; assets: OrphanAsset[] }>();
    for (const a of loose) {
      const label =
        (a.location && a.location.trim()) ||
        (a.areaSlug && a.areaSlug.replace(/-/g, " ")) ||
        "Other";
      const key = label.toLowerCase();
      const existing = groups.get(key);
      if (existing) {
        existing.assets.push(a);
      } else {
        groups.set(key, {
          label: capitalizeWords(label),
          areaSlug: a.areaSlug,
          assets: [a],
        });
      }
    }

    // One tile per location group. Hero = first photo, rest in gallery.
    const tiles: ProjectTile[] = Array.from(groups.entries()).map(([key, g]) => {
      const first = g.assets[0];
      return {
        id: `location:${key}`,
        // slug used as the URL fragment when the tile links somewhere —
        // orphan groups open the inline lightbox instead of navigating.
        slug: key,
        title: g.label,
        location: g.label,
        areaSlug: g.areaSlug,
        hero: {
          url: first.secureUrl,
          publicId: first.publicId,
          alt: first.alt,
          width: first.width,
          height: first.height,
        },
        photos: g.assets.map((a) => ({
          id: a.id,
          publicId: a.publicId,
          secureUrl: a.secureUrl,
          kind: a.kind,
          alt: a.alt,
          title: a.title,
          description: a.description,
          width: a.width,
          height: a.height,
        })),
        photoCount: g.assets.length,
      };
    });

    // Sort groups by photo count desc so the richest ones lead.
    tiles.sort((a, b) => b.photoCount - a.photoCount);
    return tiles;
  } catch {
    return [];
  }
}

function capitalizeWords(s: string): string {
  return s
    .split(/\s+/)
    .map((w) => (w.length > 0 ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(" ");
}

export default async function CategoryServicePage({ params }: Props) {
  const service = findService(params.service);
  if (!service) notFound();

  const projects = await loadProjectsForService(service.slug);
  // Exclude every asset already represented by a real Project so orphan
  // groups don't double-count.
  const linkedAssetIds = new Set<string>();
  for (const p of projects) for (const ph of p.photos) linkedAssetIds.add(ph.id);
  // Always load location-grouped orphan tiles alongside real Projects so
  // photos uploaded before Projects existed still get bundled by their
  // job site. Sprint 21.14.
  const orphanTiles = await loadOrphanPhotoTiles(service.slug, linkedAssetIds);
  const allTiles = [...projects, ...orphanTiles];

  return (
    <main className="bg-cream px-4 pb-20 pt-24 md:px-8">
      <section className="mx-auto max-w-7xl">
        <BreadcrumbTrail
          crumbs={[
            { label: "Home", href: "/" },
            { label: "Categories", href: "/categories" },
            { label: service.shortTitle, href: `/categories/${service.slug}` },
          ]}
        />

        <p className="font-ui text-sm uppercase tracking-widest text-red">Category</p>
        <h1 className="mt-3 text-4xl text-charcoal md:text-5xl">{service.shortTitle}</h1>
        <p className="mt-4 max-w-3xl text-base text-gray-mid">
          Tap any project to open full-screen. Swipe between photos, pinch to zoom.
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href={`/quote?service=${service.slug}`}
            className="font-ui rounded-sm bg-red px-5 py-2 text-xs font-semibold uppercase tracking-wider text-white transition hover:opacity-90"
          >
            Get a Quote
          </Link>
          <Link
            href={`/services/${service.slug}`}
            className="font-ui rounded-sm border border-gray-300 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-charcoal transition hover:border-red hover:text-red"
          >
            About {service.shortTitle}
          </Link>
        </div>

        {allTiles.length === 0 ? (
          <div className="mt-10 rounded-xl border border-gray-200 bg-white p-8 text-center">
            <p className="text-gray-mid">
              {service.shortTitle} photos are being added. Give us a shout —{" "}
              <Link href={`/quote?service=${service.slug}`} className="text-red underline">
                get a quote
              </Link>
              .
            </p>
          </div>
        ) : (
          <div className="mt-10">
            <CategoryProjectGrid tiles={allTiles} />
          </div>
        )}
      </section>
    </main>
  );
}
