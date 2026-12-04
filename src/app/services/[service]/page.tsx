import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import TrackedLink from "@/components/analytics/TrackedLink";
import ProjectCard from "@/components/projects/ProjectCard";
import ProjectRecordCard from "@/components/projects/ProjectRecordCard";
import ProjectSectionEmptyState from "@/components/projects/ProjectSectionEmptyState";
import BreadcrumbTrail from "@/components/seo/BreadcrumbTrail";
import FAQSchema from "@/components/seo/FAQSchema";
import LocalBusinessSchema from "@/components/seo/LocalBusinessSchema";
import ServiceSchema from "@/components/seo/ServiceSchema";
import FilterableGallery, { type FilterFacets } from "@/components/gallery/FilterableGallery";
import ServiceReviewBand from "@/components/public/ServiceReviewBand";
import { findService, ACTIVE_SERVICES } from "@/content/services";
import { getProjectsByService } from "@/content/projects";
import { getServiceContentAuditRowBySlug } from "@/lib/contentAudit.server";
import { getServiceAssets } from "@/lib/portfolio.server";
import { buildQuoteHref } from "@/lib/publicLeadCtas";
import { listPublicProjects } from "@/lib/projectRecords.server";
import { buildFacetCanonical } from "@/lib/seo";
import { db } from "@/lib/db";
import { findArea } from "@/content/areas";

/**
 * Build the facets for the service-page gallery. Scoped to this service only
 * — so the Finish/Color/Area/Material chips are the ones that actually appear
 * on this service's photos.
 * Sprint 21.
 */
async function loadServiceFacets(serviceSlug: string): Promise<FilterFacets> {
  try {
    const assets = await db.asset.findMany({
      where: {
        published: true,
        OR: [
          { primaryServiceSlug: serviceSlug },
          { tags: { some: { serviceType: { slug: serviceSlug, tagType: "SERVICE" } } } },
        ],
      },
      select: {
        areaSlug: true,
        materials: true,
        finish: true,
        paintColors: {
          select: { paintColor: { select: { brand: true, name: true, code: true } } },
        },
      },
    });

    const areaSet = new Set<string>();
    for (const a of assets) if (a.areaSlug) areaSet.add(a.areaSlug);
    const areas = Array.from(areaSet)
      .sort()
      .map((slug) => ({ slug, label: findArea(slug)?.name ?? slug.replace(/-/g, " ") }));

    const matCounts = new Map<string, number>();
    for (const a of assets) {
      for (const m of a.materials ?? []) {
        const k = m.trim();
        if (!k) continue;
        matCounts.set(k, (matCounts.get(k) ?? 0) + 1);
      }
    }
    const materials = Array.from(matCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([label, count]) => ({ label, count }));

    const finishCounts = new Map<string, number>();
    for (const a of assets) if (a.finish) finishCounts.set(a.finish, (finishCounts.get(a.finish) ?? 0) + 1);
    const finishLabel = (slug: string) =>
      ({ "stain-grade": "Stain Grade", "paint-grade": "Paint Grade", "natural-clear": "Natural / Clear", matte: "Matte", satin: "Satin", gloss: "Gloss", mixed: "Mixed" } as Record<string, string>)[slug] ?? slug.replace(/-/g, " ");
    const finishes = Array.from(finishCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([slug, count]) => ({ slug, label: finishLabel(slug), count }));

    const colorCounts = new Map<string, { label: string; count: number }>();
    for (const a of assets) {
      for (const link of a.paintColors ?? []) {
        const c = link.paintColor;
        if (!c) continue;
        const key = `${c.brand}:${c.code}`.toLowerCase();
        const existing = colorCounts.get(key);
        if (existing) existing.count += 1;
        else colorCounts.set(key, { label: c.name, count: 1 });
      }
    }
    const colors = Array.from(colorCounts.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 8)
      .map(([slug, { label, count }]) => ({ slug, label, count }));

    return {
      services: ACTIVE_SERVICES.map((s) => ({ slug: s.slug, label: s.shortTitle })),
      finishes,
      colors,
      areas,
      materials,
    };
  } catch {
    return {
      services: ACTIVE_SERVICES.map((s) => ({ slug: s.slug, label: s.shortTitle })),
      finishes: [],
      colors: [],
      areas: [],
      materials: [],
    };
  }
}

const CTA_TRUST_ITEMS = ["Free quote", "Local install", "Built to fit", "Clear next steps"] as const;

type Props = {
  params: {
    service: string;
  };
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const service = findService(params.service);
  if (!service) {
    return {
      title: "Service Not Found | Sublime Design NV",
      description: "Service page not found.",
    };
  }
  const readiness = await getServiceContentAuditRowBySlug(service.slug);
  return {
    title: service.seoTitle,
    description: service.seoDescription,
    alternates: {
      canonical: buildFacetCanonical(`/services/${service.slug}`),
    },
    robots: readiness?.shouldNoindex ? { index: false, follow: true } : undefined,
    openGraph: {
      title: service.seoTitle,
      description: service.seoDescription,
      url: buildFacetCanonical(`/services/${service.slug}`),
    },
  };
}

export default async function ServiceDetailPage({ params }: Props) {
  const service = findService(params.service);
  if (!service) notFound();

  const quoteHref = buildQuoteHref({
    sourceType: "service-page",
    sourcePath: `/services/${service.slug}`,
    serviceSlug: service.slug,
    ctaLabel: service.ctaLabel,
  });

  const [linkedProjects, registryProjects, serviceAssets, galleryFacets] = await Promise.all([
    listPublicProjects({ serviceSlug: service.slug, limit: 3 }),
    Promise.resolve(getProjectsByService(service.slug)),
    getServiceAssets(service.slug).catch(() => []),
    loadServiceFacets(service.slug),
  ]);

  const hasRegistryProjects = linkedProjects.length > 0 || registryProjects.length > 0;
  const hasServiceAssets = serviceAssets.length > 0;
  const hasContent = hasRegistryProjects || hasServiceAssets;

  const relatedServiceDefs = service.relatedServices
    .map((slug) => ACTIVE_SERVICES.find((candidate) => candidate.slug === slug))
    .filter((candidate): candidate is NonNullable<typeof candidate> => Boolean(candidate));

  const fallbackProjects = relatedServiceDefs
    .flatMap((related) => getProjectsByService(related.slug))
    .filter((project, index, projects) =>
      projects.findIndex((candidate) => candidate.slug === project.slug) === index,
    )
    .slice(0, 3);

  const visibleProjectCards = linkedProjects.length
    ? linkedProjects
    : registryProjects.length > 0
      ? registryProjects.slice(0, 3)
      : fallbackProjects;

  return (
    <main className="bg-white pb-24 pt-24">
      <LocalBusinessSchema />
      <ServiceSchema service={service} />
      {service.faq.length > 0 && <FAQSchema items={service.faq} />}

      <section className="mx-auto max-w-7xl px-4 md:px-8">
        <BreadcrumbTrail
          crumbs={[
            { label: "Home", href: "/" },
            { label: "Services", href: "/services" },
            { label: service.shortTitle, href: `/services/${service.slug}` },
          ]}
        />
        <p className="font-ui text-sm uppercase tracking-[0.18em] text-red">Service</p>
        <h1 className="mt-3 text-4xl text-charcoal md:text-5xl">{service.heroHeadline}</h1>
        <p className="mt-4 max-w-2xl text-lg text-gray-mid">{service.shortDescription}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <TrackedLink
            href={quoteHref}
            eventName="proof_cta_click"
            eventParams={{
              page_type: "service",
              service_slug: service.slug,
              cta_location: "service_hero_quote_cta",
            }}
            className="font-ui rounded-sm bg-red px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
          >
            {service.ctaLabel}
          </TrackedLink>
          <Link
            href="#service-proof"
            className="font-ui rounded-sm border border-gray-300 px-5 py-3 text-sm font-semibold text-charcoal transition hover:border-red hover:text-red"
          >
            View Recent Work
          </Link>
        </div>
      </section>

      {/* Sprint 21.31 — social proof above the fold */}
      <ServiceReviewBand serviceSlug={service.slug} />

      <section id="service-proof" className="mx-auto mt-12 max-w-7xl px-4 md:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="font-ui text-xs uppercase tracking-widest text-red">Gallery</p>
            <h2 className="mt-2 text-3xl text-charcoal">Recent Work</h2>
          </div>
          <Link href="/projects" className="font-ui text-sm font-semibold text-red">
            View All Projects →
          </Link>
        </div>

        {!hasContent ? (
          <div className="mt-6">
            <ProjectSectionEmptyState
              copy={`${service.shortTitle} photos are still being added, but the category is active and quote-ready. Send the opening, wall, or room details and we will guide the right scope, finish path, and install approach.`}
              ctaHref={quoteHref}
              ctaLabel={service.ctaLabel}
            />
            {visibleProjectCards.length > 0 ? (
              <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {visibleProjectCards.map((project) =>
                  "assets" in project ? (
                    <ProjectRecordCard
                      key={project.id}
                      project={project}
                      pageType="service"
                      sourceSlug={service.slug}
                    />
                  ) : (
                    <ProjectCard
                      key={project.slug}
                      project={project}
                      pageType="service"
                      sourceSlug={service.slug}
                    />
                  ),
                )}
              </div>
            ) : null}
          </div>
        ) : (
          <div>
            {hasServiceAssets ? (
              <FilterableGallery
                facets={galleryFacets}
                lockedService={service.slug}
                defaultView="photos"
              />
            ) : null}
            {!hasServiceAssets && visibleProjectCards.length > 0 ? (
              <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {visibleProjectCards.map((project) =>
                  "assets" in project ? (
                    <ProjectRecordCard
                      key={project.id}
                      project={project}
                      pageType="service"
                      sourceSlug={service.slug}
                    />
                  ) : (
                    <ProjectCard
                      key={project.slug}
                      project={project}
                      pageType="service"
                      sourceSlug={service.slug}
                    />
                  ),
                )}
              </div>
            ) : null}
          </div>
        )}
      </section>

      <section className="mx-auto mt-16 max-w-7xl px-4 md:px-8">
        <div className="rounded-xl border border-gray-200 bg-cream p-6 md:p-8">
          <p className="font-ui text-xs uppercase tracking-widest text-red">Highlights</p>
          <ul className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
            {service.valueBullets.slice(0, 4).map((bullet) => (
              <li key={bullet} className="flex items-start gap-3 text-sm text-charcoal">
                <span className="mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-red" />
                {bullet}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Sprint 21.40 — visible FAQ section. The schema was already
          emitted for SEO; now the Q&A render on the page too. */}
      {service.faq.length > 0 ? (
        <section className="mx-auto mt-16 max-w-4xl px-4 md:px-8">
          <h2 className="text-2xl text-charcoal md:text-3xl">
            Frequently asked questions
          </h2>
          <div className="mt-6 divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            {service.faq.map((item, i) => (
              <details
                key={item.question}
                className="group"
                open={i === 0}
              >
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 px-5 py-4 transition-colors hover:bg-cream">
                  <h3 className="text-base font-semibold text-charcoal md:text-lg">
                    {item.question}
                  </h3>
                  <span className="font-ui mt-1 flex-shrink-0 rounded-full border border-gray-300 px-2 py-0.5 text-xs text-charcoal transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <div className="px-5 pb-5 text-[15px] leading-7 text-gray-mid">
                  {item.answer}
                </div>
              </details>
            ))}
          </div>
        </section>
      ) : null}

      {relatedServiceDefs.length > 0 ? (
        <section className="mx-auto mt-16 max-w-7xl px-4 md:px-8">
          <h2 className="text-2xl text-charcoal">Related Services</h2>
          <div className="mt-6 flex flex-wrap gap-3">
            {relatedServiceDefs.map((related) => (
              <Link
                key={related.slug}
                href={`/services/${related.slug}`}
                className="rounded-lg border border-gray-200 bg-cream px-5 py-3 text-sm font-medium text-charcoal transition hover:border-red hover:text-red"
              >
                {related.shortTitle}
              </Link>
            ))}
            <Link
              href="/services"
              className="rounded-lg border border-gray-200 bg-white px-5 py-3 text-sm font-medium text-gray-mid transition hover:border-red hover:text-red"
            >
              All Services →
            </Link>
          </div>
        </section>
      ) : null}

      <section className="mx-auto mt-14 max-w-7xl px-4 md:px-8">
        <div className="rounded-xl bg-red px-6 py-10 text-white md:px-10">
          <h2 className="text-3xl md:text-4xl">{service.ctaLabel}</h2>
          <p className="mt-3 max-w-2xl text-white/90">
            Send your details and we will reply with next steps, timeline, and quote options.
          </p>
          <TrackedLink
            href={quoteHref}
            eventName="proof_cta_click"
            eventParams={{
              page_type: "service",
              service_slug: service.slug,
              cta_location: "service_quote_cta",
            }}
            className="font-ui mt-6 inline-block rounded-sm bg-white px-6 py-3 text-sm font-semibold text-red"
          >
            {service.ctaLabel}
          </TrackedLink>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1.5">
            {CTA_TRUST_ITEMS.map((item) => (
              <span key={item} className="font-ui text-xs text-white/70">
                {item}
              </span>
            ))}
          </div>
          <p className="mt-4 max-w-2xl text-sm text-white/85">
            We answer with next steps, scheduling guidance, and whether a site measure is the right
            move for the job.
          </p>
        </div>
      </section>
    </main>
  );
}
