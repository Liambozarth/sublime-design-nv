import "server-only";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";

/**
 * Server helpers for the invite-only client review system.
 *
 * Sprint 21.34.
 */

const INVITE_EXPIRY_DAYS = 60;
const TOKEN_BYTES = 24; // 48-char base64url

export function generateInviteToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function buildInviteUrl(token: string, baseUrl?: string): string {
  const base =
    baseUrl ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://www.sublimedesignnv.com";
  return `${base.replace(/\/+$/, "")}/reviews/leave?t=${encodeURIComponent(token)}`;
}

export async function createReviewInvite(input: {
  createdByEmail?: string | null;
  recipientLabel?: string | null;
  recipientPhone?: string | null;
  recipientEmail?: string | null;
  serviceSlug?: string | null;
  projectSlug?: string | null;
}) {
  const token = generateInviteToken();
  const expiresAt = new Date(Date.now() + INVITE_EXPIRY_DAYS * 86400_000);
  const invite = await db.reviewInvite.create({
    data: {
      token,
      expiresAt,
      createdByEmail: input.createdByEmail || null,
      recipientLabel: input.recipientLabel?.trim() || null,
      recipientPhone: input.recipientPhone?.trim() || null,
      recipientEmail: input.recipientEmail?.trim().toLowerCase() || null,
      serviceSlug: input.serviceSlug?.trim() || null,
      projectSlug: input.projectSlug?.trim() || null,
    },
  });
  return invite;
}

/**
 * Returns the invite row only when it's valid for submission — not
 * expired, not already used.
 */
export async function findSubmittableInvite(token: string) {
  const invite = await db.reviewInvite.findUnique({
    where: { token },
    select: {
      id: true,
      token: true,
      expiresAt: true,
      usedAt: true,
      serviceSlug: true,
      projectSlug: true,
      recipientLabel: true,
    },
  });
  if (!invite) return { ok: false as const, reason: "not_found" as const };
  if (invite.usedAt) return { ok: false as const, reason: "already_used" as const };
  if (invite.expiresAt.getTime() < Date.now())
    return { ok: false as const, reason: "expired" as const };
  return { ok: true as const, invite };
}

export async function getPendingReviewCount(): Promise<number> {
  return db.clientReview.count({ where: { status: "PENDING" } });
}

/**
 * Public-facing view of approved reviews with photos, used by
 * ServiceReviewBand and /reviews.
 */
export async function listApprovedReviews(opts?: {
  serviceSlug?: string;
  limit?: number;
}) {
  const limit = opts?.limit ?? 50;
  return db.clientReview.findMany({
    where: {
      status: "APPROVED",
      ...(opts?.serviceSlug ? { serviceSlug: opts.serviceSlug } : {}),
    },
    orderBy: [
      { featured: "desc" },
      { sortOrder: "asc" },
      { approvedAt: "desc" },
    ],
    take: limit,
    select: {
      id: true,
      name: true,
      location: true,
      rating: true,
      body: true,
      serviceSlug: true,
      projectSlug: true,
      approvedAt: true,
      featured: true,
      photos: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          publicId: true,
          secureUrl: true,
          kind: true,
          width: true,
          height: true,
          duration: true,
        },
      },
    },
  });
}
