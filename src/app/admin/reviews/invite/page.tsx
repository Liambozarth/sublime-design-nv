import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { buildInviteUrl } from "@/lib/clientReviews.server";
import { ACTIVE_SERVICES } from "@/content/services";
import ReviewInviteClient from "@/components/admin/ReviewInviteClient";

export const dynamic = "force-dynamic";

/**
 * /admin/reviews/invite — generate a per-recipient invite link to
 * text / email to a past client.
 *
 * Sprint 21.34.
 */
export default async function AdminReviewInvitePage() {
  await requireAdmin("/admin/reviews/invite");

  const recentInvites = await db.reviewInvite.findMany({
    orderBy: { createdAt: "desc" },
    take: 25,
    select: {
      id: true,
      token: true,
      createdAt: true,
      expiresAt: true,
      usedAt: true,
      recipientLabel: true,
      recipientPhone: true,
      recipientEmail: true,
      clientReview: { select: { id: true, status: true } },
    },
  });

  const invitesPayload = recentInvites.map((i) => ({
    id: i.id,
    url: buildInviteUrl(i.token),
    createdAt: i.createdAt.toISOString(),
    expiresAt: i.expiresAt.toISOString(),
    usedAt: i.usedAt?.toISOString() ?? null,
    recipientLabel: i.recipientLabel,
    recipientPhone: i.recipientPhone,
    recipientEmail: i.recipientEmail,
    reviewStatus: i.clientReview?.status ?? null,
  }));

  const services = ACTIVE_SERVICES.map((s) => ({
    slug: s.slug,
    label: s.shortTitle,
  }));

  return (
    <main className="bg-cream px-4 pb-16 pt-8 md:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="mt-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl text-charcoal md:text-4xl">
              New Review Invite
            </h1>
            <p className="mt-2 text-gray-mid">
              Fill in who it&apos;s for, hit generate, copy the link into a
              text or email. Links expire after 60 days.
            </p>
          </div>
          <Link
            href="/admin/reviews"
            className="font-ui rounded-sm border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-charcoal hover:border-red hover:text-red"
          >
            ← Back to Reviews
          </Link>
        </div>

        <div className="mt-8">
          <ReviewInviteClient services={services} recent={invitesPayload} />
        </div>
      </div>
    </main>
  );
}
