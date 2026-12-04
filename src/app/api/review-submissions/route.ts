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
const MAX_PHOTO_BYTES = 20 * 1024 * 1024; // 20MB per image
const MAX_VIDEOS = 2;
const MAX_VIDEO_BYTES = 200 * 1024 * 1024; // 200MB per video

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

  // Sprint 21.40 — video testimonials allowed, bigger size cap.
  const videoFiles = form
    .getAll("videos")
    .filter((f): f is File => f instanceof File && f.size > 0)
    .slice(0, MAX_VIDEOS);
  for (const f of videoFiles) {
    if (f.size > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        { ok: false, error: `Video "${f.name}" is larger than 200MB` },
        { status: 400 },
      );
    }
    if (!f.type.startsWith("video/")) {
      return NextResponse.json(
        { ok: false, error: `"${f.name}" is not a video` },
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

  // Upload each file. Photo failures don't kill the review submit —
  // Brandon can reject or edit in moderation if something looks wrong.
  type UploadRow = {
    publicId: string;
    secureUrl: string;
    kind: "IMAGE" | "VIDEO";
    width?: number;
    height?: number;
    duration?: number;
    format?: string;
    bytes?: number;
  };
  const uploaded: UploadRow[] = [];

  for (const f of photoFiles) {
    try {
      const buf = Buffer.from(await f.arrayBuffer());
      uploaded.push(await uploadReviewPhotoToCloudinary(buf, review.id, "image"));
    } catch (err) {
      console.error("[review-submissions] photo upload failed:", err);
    }
  }
  for (const f of videoFiles) {
    try {
      const buf = Buffer.from(await f.arrayBuffer());
      uploaded.push(await uploadReviewPhotoToCloudinary(buf, review.id, "video"));
    } catch (err) {
      console.error("[review-submissions] video upload failed:", err);
    }
  }

  if (uploaded.length > 0) {
    await db.clientReviewPhoto.createMany({
      data: uploaded.map((u, i) => ({
        reviewId: review.id,
        publicId: u.publicId,
        secureUrl: u.secureUrl,
        kind: u.kind,
        width: u.width ?? null,
        height: u.height ?? null,
        duration: u.duration ?? null,
        format: u.format ?? null,
        bytes: u.bytes ?? null,
        position: i,
      })),
    });
  }

  return NextResponse.json({
    ok: true,
    reviewId: review.id,
    photosUploaded: uploaded.filter((u) => u.kind === "IMAGE").length,
    videosUploaded: uploaded.filter((u) => u.kind === "VIDEO").length,
  });
}
