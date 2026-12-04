import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditBlogSeo } from "@/lib/blog/seoScore";
import BlogReviewClient from "@/components/admin/BlogReviewClient";

export const dynamic = "force-dynamic";

/**
 * /admin/blog/review
 *
 * Mobile-first approval queue for AI-generated blog posts.
 * Posts in PENDING_REVIEW surface here with SEO score, hero image,
 * excerpt, and quick Approve / Reject / Edit buttons.
 *
 * Sprint 21.38.
 */
export default async function AdminBlogReviewPage() {
  await requireAdmin("/admin/blog/review");

  const posts = await db.blogPost.findMany({
    where: { status: "PENDING_REVIEW" },
    orderBy: [{ aiGeneratedAt: "desc" }, { createdAt: "desc" }],
    take: 50,
    include: {
      featuredAsset: { select: { secureUrl: true, alt: true } },
      _count: { select: { assets: true } },
    },
  });

  const payload = posts.map((p) => {
    const seo = auditBlogSeo({
      bodyMarkdown: p.bodyMarkdown,
      seoTitle: p.seoTitle,
      seoDescription: p.seoDescription,
    });
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      excerpt: p.excerpt,
      serviceSlug: p.serviceSlug,
      areaSlug: p.areaSlug,
      aiModel: p.aiModel,
      aiPromptKey: p.aiPromptKey,
      aiGeneratedAt: p.aiGeneratedAt?.toISOString() ?? null,
      heroUrl: p.featuredAsset?.secureUrl ?? null,
      heroAlt: p.featuredAsset?.alt ?? p.title,
      assetCount: p._count.assets,
      seo,
    };
  });

  return (
    <main className="bg-cream pb-16 pt-6 md:pt-8">
      <div className="mx-auto max-w-5xl px-4 md:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl text-charcoal md:text-4xl">Blog review queue</h1>
            <p className="mt-1 text-sm text-gray-mid">
              Tyler-approval before anything goes live.
              {payload.length > 0
                ? ` ${payload.length} pending.`
                : " Nothing waiting."}
            </p>
          </div>
          <Link
            href="/admin/blog"
            className="font-ui rounded-sm border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-charcoal hover:border-red hover:text-red"
          >
            ← Back to Blog
          </Link>
        </div>

        <div className="mt-6">
          <BlogReviewClient posts={payload} />
        </div>
      </div>
    </main>
  );
}
