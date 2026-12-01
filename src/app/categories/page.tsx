import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { ACTIVE_SERVICES } from "@/content/services";
import BreadcrumbTrail from "@/components/seo/BreadcrumbTrail";
import { buildFacetCanonical } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const revalidate = 600;

export const metadata: Metadata = {
  title: "Browse Categories | Sublime Design NV",
  description:
    "Browse custom carpentry projects by category — floating shelves, barn doors, cabinets, mantels, media walls, faux beams, custom closets, and more across the Las Vegas valley.",
  alternates: { canonical: buildFacetCanonical("/categories") },
  openGraph: {
    title: "Browse Categories | Sublime Design NV",
    description:
      "Every type of custom carpentry we build — tap a category to see real projects.",
    url: buildFacetCanonical("/categories"),
  },
};

/**
 * Fetch a cover image per service. Admin-pinned category-hero assets
 * (Asset.categoryHeroSlug set) win; otherwise fall back to the newest
 * published image tagged with that service.
 */
async function loadServiceCovers(): Promise<Map<string, { url: string; alt: string | null; publicId: string }>> {
  try {
    // Admin-pinned category heroes first — these override the fallback.
    const pinned = await db.asset.findMany({
      where: { published: true, kind: "IMAGE", categoryHeroSlug: { not: null } },
      select: {
        categoryHeroSlug: true,
        secureUrl: true,
        publicId: true,
        alt: true,
      },
    });
    const map = new Map<string, { url: string; alt: string | null; publicId: string }>();
    for (const p of pinned) {
      if (p.categoryHeroSlug) {
        map.set(p.categoryHeroSlug, {
          url: p.secureUrl,
          alt: p.alt,
          publicId: p.publicId,
        });
      }
    }

    // Fallback for services with no pinned hero — newest published image.
    const covers = await db.asset.findMany({
      where: { published: true, kind: "IMAGE" },
      orderBy: [
        { publishedAt: { sort: "desc", nulls: "last" } },
        { id: "desc" },
      ],
      select: {
        primaryServiceSlug: true,
        secureUrl: true,
        publicId: true,
        alt: true,
      },
    });
    for (const c of covers) {
      if (c.primaryServiceSlug && !map.has(c.primaryServiceSlug)) {
        map.set(c.primaryServiceSlug, {
          url: c.secureUrl,
          alt: c.alt,
          publicId: c.publicId,
        });
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

async function loadServiceCounts(): Promise<Map<string, number>> {
  try {
    const rows = await db.asset.groupBy({
      by: ["primaryServiceSlug"],
      where: { published: true, kind: "IMAGE" },
      _count: { _all: true },
    });
    const map = new Map<string, number>();
    for (const r of rows) {
      if (r.primaryServiceSlug) {
        map.set(r.primaryServiceSlug, r._count._all);
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

export default async function CategoriesPage() {
  const [covers, counts] = await Promise.all([loadServiceCovers(), loadServiceCounts()]);

  // Sort services: ones with photos first, by photo count desc. Empty last.
  const services = [...ACTIVE_SERVICES].sort((a, b) => {
    const ca = counts.get(a.slug) ?? 0;
    const cb = counts.get(b.slug) ?? 0;
    return cb - ca;
  });

  return (
    <main className="bg-cream px-4 pb-20 pt-24 md:px-8">
      <section className="mx-auto max-w-7xl">
        <BreadcrumbTrail
          crumbs={[
            { label: "Home", href: "/" },
            { label: "Categories", href: "/categories" },
          ]}
        />

        <p className="font-ui text-sm uppercase tracking-widest text-red">Browse</p>
        <h1 className="mt-3 text-4xl text-charcoal md:text-5xl">All Categories</h1>
        <p className="mt-4 max-w-3xl text-base text-gray-mid">
          Every type of custom carpentry we build. Tap a category to see real projects.
        </p>

        {/* 2 columns on mobile, 3 on tablet, 4 on desktop */}
        <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {services.map((service) => {
            const cover = covers.get(service.slug);
            const count = counts.get(service.slug) ?? 0;
            return (
              <Link
                key={service.slug}
                href={`/categories/${service.slug}`}
                className="group relative block aspect-square overflow-hidden rounded-xl bg-charcoal text-white shadow-sm transition hover:shadow-lg"
              >
                {cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={cover.url}
                    alt={cover.alt ?? service.shortTitle}
                    className="absolute inset-0 h-full w-full object-cover opacity-85 transition-transform duration-500 group-hover:scale-105"
                    style={{ objectPosition: "center 35%" }}
                    loading="lazy"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-charcoal to-navy opacity-90" />
                )}
                {/* Dark gradient so the label stays legible over any photo */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
                  <h2 className="font-display text-base leading-tight sm:text-lg md:text-xl">
                    {service.shortTitle}
                  </h2>
                  {count > 0 ? (
                    <p className="mt-0.5 font-ui text-[10px] uppercase tracking-wider text-white/80">
                      {count} {count === 1 ? "photo" : "photos"}
                    </p>
                  ) : (
                    <p className="mt-0.5 font-ui text-[10px] uppercase tracking-wider text-white/60">
                      Quote on request
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}
