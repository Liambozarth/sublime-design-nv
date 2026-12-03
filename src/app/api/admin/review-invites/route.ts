import { NextResponse } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { buildInviteUrl, createReviewInvite } from "@/lib/clientReviews.server";
import { db } from "@/lib/db";

/**
 * POST /api/admin/review-invites
 *   Create a new review invite. Returns the shareable link the admin
 *   texts / emails to the client.
 *
 * GET  /api/admin/review-invites
 *   List recent invites with their usage status.
 *
 * Sprint 21.34.
 */

export async function POST(request: Request) {
  const session = await requireAdminApiSession();
  if (!session) return unauthorizedResponse();

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const asString = (k: string) =>
    typeof body[k] === "string" ? (body[k] as string) : null;

  const invite = await createReviewInvite({
    createdByEmail: session.user?.email ?? null,
    recipientLabel: asString("recipientLabel"),
    recipientPhone: asString("recipientPhone"),
    recipientEmail: asString("recipientEmail"),
    serviceSlug: asString("serviceSlug"),
    projectSlug: asString("projectSlug"),
  });

  return NextResponse.json({
    ok: true,
    invite: {
      id: invite.id,
      token: invite.token,
      url: buildInviteUrl(invite.token),
      expiresAt: invite.expiresAt.toISOString(),
      recipientLabel: invite.recipientLabel,
    },
  });
}

export async function GET() {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  const invites = await db.reviewInvite.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      token: true,
      createdAt: true,
      expiresAt: true,
      usedAt: true,
      recipientLabel: true,
      recipientPhone: true,
      recipientEmail: true,
      serviceSlug: true,
      projectSlug: true,
      clientReview: { select: { id: true, status: true } },
    },
  });

  return NextResponse.json({
    ok: true,
    invites: invites.map((i) => ({
      id: i.id,
      url: buildInviteUrl(i.token),
      createdAt: i.createdAt.toISOString(),
      expiresAt: i.expiresAt.toISOString(),
      usedAt: i.usedAt?.toISOString() ?? null,
      recipientLabel: i.recipientLabel,
      recipientPhone: i.recipientPhone,
      recipientEmail: i.recipientEmail,
      serviceSlug: i.serviceSlug,
      projectSlug: i.projectSlug,
      reviewId: i.clientReview?.id ?? null,
      reviewStatus: i.clientReview?.status ?? null,
    })),
  });
}
