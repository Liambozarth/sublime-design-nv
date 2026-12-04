import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import ReviewsModerationClient from "@/components/admin/ReviewsModerationClient";

export const dynamic = "force-dynamic";

/**
 * /admin/reviews — moderation queue.
 * Lists pending reviews first, then approved, then rejected.
 *
 * Sprint 21.34.
 */
export default async function AdminReviewsPage() {
  await requireAdmin("/admin/reviews");

  const reviews = await db.clientReview.findMany({
    orderBy: [
      { status: "asc" }, // APPROVED, PENDING, REJECTED — alphabetical
      { createdAt: "desc" },
    ],
    take: 300,
    include: {
      photos: { orderBy: { position: "asc" } },
    },
  });

  const payload = reviews.map((r) => ({
    id: r.id,
    name: r.name,
    location: r.location,
    email: r.email,
    rating: r.rating,
    body: r.body,
    serviceSlug: r.serviceSlug,
    projectSlug: r.projectSlug,
    status: r.status,
    featured: r.featured,
    rejectionNote: r.rejectionNote,
    createdAt: r.createdAt.toISOString(),
    approvedAt: r.approvedAt?.toISOString() ?? null,
    photos: r.photos.map((p) => ({
      id: p.id,
      secureUrl: p.secureUrl,
      kind: p.kind as "IMAGE" | "VIDEO",
      width: p.width,
      height: p.height,
    })),
  }));

  return (
    <main className="bg-cream px-4 pb-16 pt-8 md:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mt-8 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl text-charcoal md:text-4xl">
              Client Reviews
            </h1>
            <p className="mt-2 text-gray-mid">
              Approve, reject, or feature reviews submitted through the public
              link.
            </p>
          </div>
          <Link
            href="/admin/reviews/invite"
            className="font-ui rounded-sm bg-red px-4 py-2.5 text-sm font-semibold text-white"
          >
            + New Invite Link
          </Link>
        </div>

        <div className="mt-8">
          <ReviewsModerationClient reviews={payload} />
        </div>
      </div>
    </main>
  );
}
