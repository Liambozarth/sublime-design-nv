import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import BreadcrumbTrail from "@/components/seo/BreadcrumbTrail";
import { buildFacetCanonical, getSiteUrl } from "@/lib/seo";
import { loadAssetUrls, renderPostHtml } from "@/lib/blog/render";

export const revalidate = 600;

type Props = { params: { slug: string } };

async function getPost(slug: string) {
  return db.blogPost.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      title: true,
      excerpt: true,
      bodyMarkdown: true,
      status: true,
      publishedAt: true,
      seoTitle: true,
      seoDescription: true,
      serviceSlug: true,
      areaSlug: true,
      featuredAsset: {
        select: { secureUrl: true, alt: true, width: true, height: true },
      },
    },
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost(params.slug);
  if (!post || post.status !== "PUBLISHED") return {};

  const title = post.seoTitle || post.title;
  const description =
    post.seoDescription ||
    post.excerpt ||
    `${post.title} — a project write-up from Sublime Design NV, custom finish carpentry in Las Vegas.`;
  const canonical = buildFacetCanonical(`/blog/${post.slug}`);
  const image = post.featuredAsset?.secureUrl;

  return {
    title: `${title} | Sublime Design NV`,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${title} | Sublime Design NV`,
      description,
      url: canonical,
      type: "article",
      images: image ? [{ url: image, alt: post.featuredAsset?.alt || post.title }] : undefined,
      publishedTime: post.publishedAt?.toISOString(),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: `${title} | Sublime Design NV`,
      description,
      images: image ? [image] : undefined,
    },
  };
}

export default async function BlogDetailPage({ params }: Props) {
  const post = await getPost(params.slug);
  if (!post || post.status !== "PUBLISHED") notFound();

  // Guard against future-dated drafts
  if (post.publishedAt && post.publishedAt > new Date()) notFound();

  // Load asset urls keyed by publicId so we can expand the AI-generated
  // `![caption](publicId)` embeds into real Cloudinary URLs.
  const assetUrls = await loadAssetUrls(post.id);
  const html = renderPostHtml(post.bodyMarkdown, assetUrls);

  // Related: a few more posts in the same service, excluding this one.
  const related = post.serviceSlug
    ? await db.blogPost.findMany({
        where: {
          status: "PUBLISHED",
          serviceSlug: post.serviceSlug,
          NOT: { id: post.id },
        },
        orderBy: { publishedAt: "desc" },
        take: 3,
        select: {
          id: true,
          slug: true,
          title: true,
          featuredAsset: { select: { secureUrl: true, alt: true } },
        },
      })
    : [];

  return (
    <article className="mx-auto max-w-3xl px-4 py-10 md:py-16">
      <BreadcrumbTrail
        crumbs={[
          { label: "Home", href: "/" },
          { label: "Blog", href: "/blog" },
          { label: post.title, href: `/blog/${post.slug}` },
        ]}
      />

      <header className="mb-8">
        <h1 className="font-display text-3xl md:text-4xl text-charcoal">{post.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-gray-mid">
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
              <Link href={`/services/${post.serviceSlug}`} className="hover:text-red">
                <span className="capitalize">{post.serviceSlug.replace(/-/g, " ")}</span>
              </Link>
            </>
          ) : null}
          {post.areaSlug ? (
            <>
              <span>•</span>
              <Link href={`/areas/${post.areaSlug}`} className="hover:text-red">
                <span className="capitalize">{post.areaSlug.replace(/-/g, " ")}</span>
              </Link>
            </>
          ) : null}
        </div>
      </header>

      {post.featuredAsset?.secureUrl ? (
        <div
          className="relative mb-8 mx-auto overflow-hidden rounded-lg bg-cream"
          style={{
            aspectRatio:
              post.featuredAsset.width && post.featuredAsset.height
                ? `${post.featuredAsset.width} / ${post.featuredAsset.height}`
                : "16 / 10",
            maxHeight: "75vh",
            maxWidth: "100%",
          }}
        >
          <Image
            src={post.featuredAsset.secureUrl}
            alt={post.featuredAsset.alt || post.title}
            fill
            sizes="(min-width: 1024px) 768px, 100vw"
            className="object-cover"
            priority
          />
        </div>
      ) : null}

      {/* Rendered post body */}
      <div
        className="blog-prose"
        // Author-controlled content from admin review; rendered via marked with
        // the asset-embed pass in src/lib/blog/render.ts.
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {/* Related posts */}
      {related.length > 0 ? (
        <section className="mt-16 border-t border-gray-200 pt-8">
          <h2 className="font-display text-2xl text-charcoal">More like this</h2>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {related.map((r) => (
              <Link
                key={r.id}
                href={`/blog/${r.slug}`}
                className="group block overflow-hidden rounded-lg border border-gray-200 bg-white transition hover:shadow-md"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-cream">
                  {r.featuredAsset?.secureUrl ? (
                    <Image
                      src={r.featuredAsset.secureUrl}
                      alt={r.featuredAsset.alt || r.title}
                      fill
                      sizes="(min-width: 640px) 33vw, 100vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : null}
                </div>
                <div className="p-4">
                  <h3 className="text-base font-semibold text-charcoal transition group-hover:text-red">
                    {r.title}
                  </h3>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* JSON-LD: BlogPosting */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            headline: post.title,
            description: post.seoDescription || post.excerpt || undefined,
            image: post.featuredAsset?.secureUrl,
            datePublished: post.publishedAt?.toISOString(),
            dateModified: post.publishedAt?.toISOString(),
            url: `${getSiteUrl()}/blog/${post.slug}`,
            author: {
              "@type": "Organization",
              name: "Sublime Design NV LLC",
              url: getSiteUrl(),
            },
            publisher: {
              "@type": "Organization",
              name: "Sublime Design NV LLC",
              url: getSiteUrl(),
            },
            mainEntityOfPage: `${getSiteUrl()}/blog/${post.slug}`,
          }),
        }}
      />
    </article>
  );
}
