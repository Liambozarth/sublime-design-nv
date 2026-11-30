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

    const tiles: ProjectTile[] = projects
      .map((p) => {
        const photos = p.assets.map((a) => a.asset).filter((a) => a.kind === "IMAGE");
        if (photos.length === 0) return null;
        const heroPhoto = photos.find((a) => a.id === p.coverAssetId) ?? photos[0];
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

    return tiles;
  } catch {
    return [];
  }
}

/**
 * Fallback when NO Projects exist for this service: synthesize one virtual
 * Project per published photo so the category page still shows the work.
 * When even one real Project exists, we prefer those and hide the orphans
 * entirely — one tile per job, no duplicates.
 */
async function loadOrphanPhotoTiles(serviceSlug: string): Promise<ProjectTile[]> {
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
      take: 80,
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

    return assets.map((a) => ({
      id: `asset:${a.id}`,
      slug: a.id,
      title: a.title ?? "",
      location: a.location,
      areaSlug: a.areaSlug,
      hero: {
        url: a.secureUrl,
        publicId: a.publicId,
        alt: a.alt,
        width: a.width,
        height: a.height,
      },
      photos: [
        {
          id: a.id,
          publicId: a.publicId,
          secureUrl: a.secureUrl,
          kind: a.kind,
          alt: a.alt,
          title: a.title,
          description: a.description,
          width: a.width,
          height: a.height,
        },
      ],
      photoCount: 1,
    }));
  } catch {
    return [];
  }
}

export default async function CategoryServicePage({ params }: Props) {
  const service = findService(params.service);
  if (!service) notFound();

  const projects = await loadProjectsForService(service.slug);
  // Only fall back to orphan photos when NO real Projects exist. Otherwise
  // we'd show the same job multiple times (once as a Project, again per
  // loose photo) — Brandon's "4 jobs = 4 tiles" rule.
  const allTiles =
    projects.length > 0 ? projects : await loadOrphanPhotoTiles(service.slug);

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
