import Link from "next/link";
import { db } from "@/lib/db";
import { ACTIVE_SERVICES } from "@/content/services";

/**
 * Homepage categories grid — big lead photo per category, tap to browse.
 * Mirrors /categories/page.tsx's cover logic: admin-pinned categoryHeroSlug
 * wins, otherwise newest published photo for that service.
 *
 * Sprint 21.11 — replaces the old "What We Build" + "Our Work" sections.
 */
async function loadCovers(): Promise<Map<string, { url: string; alt: string | null }>> {
  try {
    // Admin-pinned heroes win
    const pinned = await db.asset.findMany({
      where: { published: true, kind: "IMAGE", categoryHeroSlug: { not: null } },
      select: { categoryHeroSlug: true, secureUrl: true, alt: true },
    });
    const map = new Map<string, { url: string; alt: string | null }>();
    for (const p of pinned) {
      if (p.categoryHeroSlug) {
        map.set(p.categoryHeroSlug, { url: p.secureUrl, alt: p.alt });
      }
    }

    // Fallback — newest published image per service
    const covers = await db.asset.findMany({
      where: { published: true, kind: "IMAGE" },
      orderBy: [
        { publishedAt: { sort: "desc", nulls: "last" } },
        { id: "desc" },
      ],
      select: { primaryServiceSlug: true, secureUrl: true, alt: true },
    });
    for (const c of covers) {
      if (c.primaryServiceSlug && !map.has(c.primaryServiceSlug)) {
        map.set(c.primaryServiceSlug, { url: c.secureUrl, alt: c.alt });
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

async function loadCounts(): Promise<Map<string, number>> {
  try {
    const rows = await db.asset.groupBy({
      by: ["primaryServiceSlug"],
      where: { published: true, kind: "IMAGE" },
      _count: { _all: true },
    });
    const map = new Map<string, number>();
    for (const r of rows) {
      if (r.primaryServiceSlug) map.set(r.primaryServiceSlug, r._count._all);
    }
    return map;
  } catch {
    return new Map();
  }
}

export default async function HomeCategories() {
  const [covers, counts] = await Promise.all([loadCovers(), loadCounts()]);

  // Services with photos first (by count desc), then the rest
  const services = [...ACTIVE_SERVICES].sort((a, b) => {
    const ca = counts.get(a.slug) ?? 0;
    const cb = counts.get(b.slug) ?? 0;
    return cb - ca;
  });

  return (
    <section className="bg-cream py-20">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <p className="font-ui text-sm uppercase tracking-widest text-red">Browse by Category</p>
        <h2 className="mt-3 text-4xl text-charcoal md:text-5xl">What We Build</h2>
        <p className="mt-4 max-w-3xl text-base text-gray-mid">
          Every type of custom carpentry we build. Tap a category to see every project.
        </p>

        {/* 2 cols mobile, 3 tablet, 4 desktop */}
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
                {/* Dark gradient for legibility */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
                  <h3 className="font-display text-base leading-tight sm:text-lg md:text-xl">
                    {service.shortTitle}
                  </h3>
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
      </div>
    </section>
  );
}
