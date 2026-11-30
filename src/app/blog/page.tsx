import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { db } from "@/lib/db";
import BreadcrumbTrail from "@/components/seo/BreadcrumbTrail";
import { buildFacetCanonical, getSiteUrl } from "@/lib/seo";

export const revalidate = 300; // 5 min — fresh enough for a blog index

export const metadata: Metadata = {
  title: "Custom Carpentry Blog | Sublime Design NV",
  description:
    "Custom cabinets, finish carpentry, and woodwork projects across Las Vegas, Henderson, and Summerlin — written up by the shop that built them.",
  alternates: { canonical: buildFacetCanonical("/blog") },
  openGraph: {
    title: "Custom Carpentry Blog | Sublime Design NV",
    description:
      "Projects, techniques, and design notes from Sublime Design NV's shop in the Las Vegas valley.",
    url: buildFacetCanonical("/blog"),
  },
};

export default async function BlogIndexPage() {
  const posts = await db.blogPost.findMany({
    where: { status: "PUBLISHED", publishedAt: { lte: new Date() } },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: 50,
    select: {
      id: true,
      slug: true,
      title: true,
      excerpt: true,
      publishedAt: true,
      serviceSlug: true,
      areaSlug: true,
      featuredAsset: { select: { secureUrl: true, alt: true } },
    },
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:py-16">
      <BreadcrumbTrail crumbs={[{ label: "Home", href: "/" }, { label: "Blog", href: "/blog" }]} />

      <header className="mb-10">
        <h1 className="font-display text-3xl md:text-5xl text-charcoal">
          The Sublime Design NV Build Log
        </h1>
        <p className="mt-3 max-w-2xl text-gray-mid">
          Finish carpentry, cabinet work, and custom woodwork from the Las Vegas valley — written
          up by the crew that built it.
        </p>
      </header>

      {posts.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-cream p-8 text-center text-gray-mid">
          Fresh posts are on the way — check back soon, or{" "}
          <Link href="/gallery" className="text-red underline">
            browse the portfolio
          </Link>{" "}
          in the meantime.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {posts.map((post) => (
            <Link
              key={post.id}
              href={`/blog/${post.slug}`}
              className="group block overflow-hidden rounded-lg border border-gray-200 bg-white transition hover:shadow-lg"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-cream">
                {post.featuredAsset?.secureUrl ? (
                  <Image
                    src={post.featuredAsset.secureUrl}
                    alt={post.featuredAsset.alt || post.title}
                    fill
                    sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
                    className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-gray-mid">
                    Sublime Design NV
                  </div>
                )}
              </div>
              <div className="p-5">
                <h2 className="font-display text-xl text-charcoal transition group-hover:text-red">
                  {post.title}
                </h2>
                {post.excerpt ? (
                  <p className="mt-2 line-clamp-3 text-sm text-gray-mid">{post.excerpt}</p>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-mid">
                  {post.publishedAt ? (
                    <time dateTime={post.publishedAt.toISOString()}>
                      {post.publishedAt.toLocaleDateString("en-US", {
                        month: "long",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </time>
                  ) : null}
                  {post.serviceSlug ? (
                    <>
                      <span>•</span>
                      <span className="capitalize">{post.serviceSlug.replace(/-/g, " ")}</span>
                    </>
                  ) : null}
                  {post.areaSlug ? (
                    <>
                      <span>•</span>
                      <span className="capitalize">{post.areaSlug.replace(/-/g, " ")}</span>
                    </>
                  ) : null}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* JSON-LD: Blog */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Blog",
            name: "Sublime Design NV Build Log",
            url: `${getSiteUrl()}/blog`,
            publisher: {
              "@type": "LocalBusiness",
              name: "Sublime Design NV LLC",
            },
            blogPost: posts.map((p) => ({
              "@type": "BlogPosting",
              headline: p.title,
              url: `${getSiteUrl()}/blog/${p.slug}`,
              datePublished: p.publishedAt?.toISOString(),
              image: p.featuredAsset?.secureUrl,
            })),
          }),
        }}
      />
    </div>
  );
}
