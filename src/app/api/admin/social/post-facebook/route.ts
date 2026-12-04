import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { SOCIAL_ENABLED } from "@/lib/social/config";
import { postToFacebook } from "@/lib/social/meta";

/**
 * Direct Facebook post. Uses the canonical FACEBOOK_* env vars via
 * the shared lib/social/meta.ts helper. The old META_* env fallback
 * was deleted in Sprint 21.36 — one source of truth.
 */
export async function POST(req: NextRequest) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  const { imageUrl, caption } = (await req.json()) as {
    imageUrl?: string;
    caption?: string;
  };

  if (!SOCIAL_ENABLED.facebook) {
    return NextResponse.json(
      { error: "Facebook not configured. See Settings → Social Accounts." },
      { status: 503 },
    );
  }
  if (!caption) {
    return NextResponse.json(
      { error: "caption is required" },
      { status: 400 },
    );
  }

  try {
    const result = await postToFacebook(caption, imageUrl);
    if (!result.id) {
      return NextResponse.json(
        { error: "Post failed", detail: result },
        { status: 500 },
      );
    }
    return NextResponse.json({ success: true, postId: result.id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
