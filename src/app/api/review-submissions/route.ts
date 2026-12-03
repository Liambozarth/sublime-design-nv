import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { findSubmittableInvite } from "@/lib/clientReviews.server";
import { uploadReviewPhotoToCloudinary } from "@/lib/cloudinary/uploadReviewPhoto";

/**
 * POST /api/review-submissions
 *   Public endpoint. Token-gated. Accepts the review form (multipart)
 *   and creates a PENDING ClientReview + photo records.
 *
 * Body is multipart/form-data:
 *   token      — the invite token (required)
 *   name       — client name
 *   location   — "Henderson, NV" or similar
 *   email      — private, optional, kept server-side
 *   rating     — "1".."5"
 *   body       — the review text
 *   photos[]   — up to 6 image files
 *   hp         — honeypot field; non-empty submissions are rejected silently
 *
 * Sprint 21.34.
 */

const MAX_PHOTOS = 6;
const MAX_PHOTO_BYTES = 20 * 1024 * 1024; // 20MB per file

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ ok: false, error: "Invalid form" }, { status: 400 });
  }

  // Honeypot
  const hp = form.get("hp");
  if (typeof hp === "string" && hp.trim().length > 0) {
    // Pretend success so bots don't retry
    return NextResponse.json({ ok: true, hp: true });
  }

  const token = (form.get("token") ?? "").toString().trim();
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "Missing invite token" },
      { status: 400 },
    );
  }

  const inviteCheck = await findSubmittableInvite(token);
  if (!inviteCheck.ok) {
    return NextResponse.json(
      { ok: false, error: `Invite ${inviteCheck.reason}` },
      { status: 400 },
    );
  }

  const name = (form.get("name") ?? "").toString().trim();
  const location = (form.get("location") ?? "").toString().trim();
  const email = (form.get("email") ?? "").toString().trim().toLowerCase();
  const ratingRaw = parseInt((form.get("rating") ?? "").toString(), 10);
  const body = (form.get("body") ?? "").toString().trim();

  const errors: string[] = [];
  if (name.length < 2) errors.push("Name is required");
  if (location.length < 2) errors.push("City is required");
  if (!(ratingRaw >= 1 && ratingRaw <= 5)) errors.push("Pick 1 to 5 stars");
  if (body.length < 10) errors.push("Review text is too short");
  if (body.length > 4000) errors.push("Review text is too long");
  if (errors.length > 0) {
    return NextResponse.json({ ok: false, error: errors.join(". ") }, { status: 400 });
  }

  const photoFiles = form
    .getAll("photos")
    .filter((f): f is File => f instanceof File && f.size > 0)
    .slice(0, MAX_PHOTOS);

  for (const f of photoFiles) {
    if (f.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { ok: false, error: `Photo "${f.name}" is larger than 20MB` },
        { status: 400 },
      );
    }
    if (!f.type.startsWith("image/")) {
      return NextResponse.json(
        { ok: false, error: `"${f.name}" is not an image` },
        { status: 400 },
      );
    }
  }

  // Grab submitter IP for light abuse signal; never shown publicly.
  const submitterIp =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    request.headers.get("x-real-ip") ||
    null;

  // Create review + mark invite used. Photos upload after so Cloudinary
  // delays don't hold the DB transaction.
  const review = await db.$transaction(async (tx) => {
    const r = await tx.clientReview.create({
      data: {
        inviteId: inviteCheck.invite.id,
        name,
        location,
        email: email || null,
        rating: ratingRaw,
        body,
        serviceSlug: inviteCheck.invite.serviceSlug,
        projectSlug: inviteCheck.invite.projectSlug,
        status: "PENDING",
        submitterIp,
      },
      select: { id: true },
    });
    await tx.reviewInvite.update({
      where: { id: inviteCheck.invite.id },
      data: { usedAt: new Date() },
    });
    return r;
  });

  // Upload photos one by one. If a single upload fails we still save the
  // review — Brandon can reject it in moderation if needed.
  const uploaded: Array<{
    publicId: string;
    secureUrl: string;
    width?: number;
    height?: number;
    format?: string;
    bytes?: number;
  }> = [];
  for (const f of photoFiles) {
    try {
      const buf = Buffer.from(await f.arrayBuffer());
      const res = await uploadReviewPhotoToCloudinary(buf, review.id);
      uploaded.push(res);
    } catch (err) {
      console.error("[review-submissions] photo upload failed:", err);
    }
  }

  if (uploaded.length > 0) {
    await db.clientReviewPhoto.createMany({
      data: uploaded.map((u, i) => ({
        reviewId: review.id,
        publicId: u.publicId,
        secureUrl: u.secureUrl,
        width: u.width ?? null,
        height: u.height ?? null,
        format: u.format ?? null,
        bytes: u.bytes ?? null,
        position: i,
      })),
    });
  }

  return NextResponse.json({
    ok: true,
    reviewId: review.id,
    photosUploaded: uploaded.length,
  });
}
