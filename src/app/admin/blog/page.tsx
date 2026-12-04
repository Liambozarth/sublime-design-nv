import Link from "next/link";
import Image from "next/image";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import BlogGenerateCard from "@/components/admin/BlogGenerateCard";

export const dynamic = "force-dynamic";

export default async function AdminBlogPage() {
  await requireAdmin("/admin/blog");

  const posts = await db.blogPost.findMany({
    orderBy: [
      { publishedAt: { sort: "desc", nulls: "last" } },
      { updatedAt: "desc" },
    ],
    take: 100,
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      publishedAt: true,
      updatedAt: true,
      serviceSlug: true,
      areaSlug: true,
      aiModel: true,
      aiGeneratedAt: true,
      featuredAsset: { select: { secureUrl: true, alt: true } },
      _count: { select: { assets: true } },
    },
  });

  const draftCount = posts.filter((p) => p.status === "DRAFT").length;
  const pendingCount = posts.filter((p) => p.status === "PENDING_REVIEW").length;
  const publishedCount = posts.filter((p) => p.status === "PUBLISHED").length;

  return (
    <main className="bg-cream px-4 pb-16 pt-8 md:px-8">
      <div className="mx-auto max-w-7xl">
        <h1 className="mt-8 text-3xl text-charcoal md:text-4xl">Blog</h1>
        <p className="mt-2 text-gray-mid">
          AI-generated SEO articles from your photo portfolio. Generate, review, publish.
        </p>

        {/* Sprint 21.38 — pending-review banner */}
        {pendingCount > 0 ? (
          <Link
            href="/admin/blog/review"
            className="mt-6 flex items-center justify-between rounded-xl border-2 border-red bg-red p-4 text-white shadow-lg transition hover:bg-red-dark"
          >
            <div>
              <p className="font-ui text-base font-bold">
                ⚡ {pendingCount} post{pendingCount === 1 ? "" : "s"} waiting for Tyler
              </p>
              <p className="font-ui mt-1 text-sm text-white/90">
                AI drafts ready for approval. Each one shows an SEO score and
                flag list.
              </p>
            </div>
            <span className="font-ui rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-red">
              Review →
            </span>
          </Link>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-6 text-sm">
          <span className="text-gray-mid">
            <strong className="text-charcoal">{posts.length}</strong> total
          </span>
          <span className="text-gray-mid">
            <strong className="text-charcoal">{pendingCount}</strong> pending review
          </span>
          <span className="text-gray-mid">
            <strong className="text-charcoal">{draftCount}</strong> drafts
          </span>
          <span className="text-gray-mid">
            <strong className="text-charcoal">{publishedCount}</strong> published
          </span>
        </div>

        {/* Generator card */}
        <div className="mt-8">
          <BlogGenerateCard />
        </div>

        {/* Post list */}
        <div className="mt-10 overflow-hidden rounded-lg border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-warm text-left text-xs uppercase tracking-wide text-gray-mid">
              <tr>
                <th className="px-4 py-3">Post</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Service / Area</th>
                <th className="px-4 py-3">Assets</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {posts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-gray-mid">
                    No posts yet. Hit <strong>Generate Draft</strong> above to create your first
                    one.
                  </td>
                </tr>
              ) : (
                posts.map((post) => (
                  <tr key={post.id} className="border-t border-gray-200 hover:bg-cream">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="relative h-12 w-16 flex-shrink-0 overflow-hidden rounded bg-cream">
                          {post.featuredAsset?.secureUrl ? (
                            <Image
                              src={post.featuredAsset.secureUrl}
                              alt={post.featuredAsset.alt || post.title}
                              fill
                              sizes="64px"
                              className="object-cover"
                            />
                          ) : null}
                        </div>
                        <div>
                          <div className="font-medium text-charcoal">{post.title}</div>
                          <div className="text-xs text-gray-mid">/blog/{post.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={post.status} />
                    </td>
                    <td className="px-4 py-3 text-gray-mid">
                      <div className="capitalize">
                        {post.serviceSlug?.replace(/-/g, " ") ?? "—"}
                      </div>
                      <div className="text-xs capitalize">
                        {post.areaSlug?.replace(/-/g, " ") ?? ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-mid">{post._count.assets}</td>
                    <td className="px-4 py-3 text-gray-mid">
                      {post.updatedAt.toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/blog/${post.id}`}
                        className="text-red hover:underline"
                      >
                        Edit
                      </Link>
                      {post.status === "PUBLISHED" ? (
                        <>
                          <span className="mx-2 text-gray-200">|</span>
                          <Link
                            href={`/blog/${post.slug}`}
                            target="_blank"
                            className="text-steel hover:underline"
                          >
                            View
                          </Link>
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}

function StatusBadge({
  status,
}: {
  status: "DRAFT" | "PENDING_REVIEW" | "PUBLISHED" | "ARCHIVED";
}) {
  const styles: Record<typeof status, string> = {
    DRAFT: "bg-yellow-100 text-yellow-800",
    PENDING_REVIEW: "bg-red text-white",
    PUBLISHED: "bg-green-100 text-green-800",
    ARCHIVED: "bg-gray-100 text-gray-600",
  };
  const labels: Record<typeof status, string> = {
    DRAFT: "DRAFT",
    PENDING_REVIEW: "PENDING",
    PUBLISHED: "PUBLISHED",
    ARCHIVED: "ARCHIVED",
  };
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}
