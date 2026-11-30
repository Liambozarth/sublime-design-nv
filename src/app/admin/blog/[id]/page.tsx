import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import BlogPostEditor from "@/components/admin/BlogPostEditor";

export const dynamic = "force-dynamic";

type Props = { params: { id: string } };

export default async function AdminBlogEditPage({ params }: Props) {
  await requireAdmin(`/admin/blog/${params.id}`);

  const post = await db.blogPost.findUnique({
    where: { id: params.id },
    include: {
      featuredAsset: { select: { id: true, publicId: true, secureUrl: true, title: true } },
      assets: {
        orderBy: { position: "asc" },
        include: {
          asset: {
            select: { id: true, publicId: true, secureUrl: true, title: true, alt: true },
          },
        },
      },
    },
  });

  if (!post) notFound();

  return (
    <main className="bg-cream px-4 pb-16 pt-8 md:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mt-8 flex items-center justify-between">
          <div>
            <Link href="/admin/blog" className="text-sm text-gray-mid hover:text-red">
              ← Back to Blog
            </Link>
            <h1 className="mt-2 text-3xl text-charcoal">Edit Post</h1>
          </div>
          {post.status === "PUBLISHED" ? (
            <Link
              href={`/blog/${post.slug}`}
              target="_blank"
              className="rounded border border-gray-300 bg-white px-3 py-1.5 text-sm text-charcoal hover:border-red hover:text-red"
            >
              View live →
            </Link>
          ) : null}
        </div>

        <div className="mt-8">
          <BlogPostEditor
            initialPost={{
              id: post.id,
              slug: post.slug,
              title: post.title,
              excerpt: post.excerpt,
              bodyMarkdown: post.bodyMarkdown,
              status: post.status,
              publishedAt: post.publishedAt?.toISOString() ?? null,
              serviceSlug: post.serviceSlug,
              areaSlug: post.areaSlug,
              featuredAssetId: post.featuredAssetId,
              seoTitle: post.seoTitle,
              seoDescription: post.seoDescription,
              aiModel: post.aiModel,
              aiTokensIn: post.aiTokensIn,
              aiTokensOut: post.aiTokensOut,
              aiGeneratedAt: post.aiGeneratedAt?.toISOString() ?? null,
            }}
            assets={post.assets.map((a) => ({
              assetId: a.assetId,
              position: a.position,
              publicId: a.asset.publicId,
              secureUrl: a.asset.secureUrl,
              title: a.asset.title,
              alt: a.asset.alt,
            }))}
          />
        </div>
      </div>
    </main>
  );
}
