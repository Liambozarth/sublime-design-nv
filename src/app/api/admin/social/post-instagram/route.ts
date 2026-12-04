import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { SOCIAL_ENABLED } from "@/lib/social/config";
import {
  createInstagramContainer,
  publishInstagramContainer,
} from "@/lib/social/meta";

/**
 * Direct Instagram post. Uses the canonical FACEBOOK_* / INSTAGRAM_*
 * env vars via the shared lib/social/meta.ts helpers. The old META_*
 * env fallback was deleted in Sprint 21.36 — one source of truth.
 */
export async function POST(req: NextRequest) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  const { imageUrl, caption } = (await req.json()) as {
    imageUrl?: string;
    caption?: string;
  };

  if (!SOCIAL_ENABLED.instagram) {
    return NextResponse.json(
      { error: "Instagram not configured. See Settings → Social Accounts." },
      { status: 503 },
    );
  }
  if (!imageUrl || !caption) {
    return NextResponse.json(
      { error: "imageUrl and caption are required" },
      { status: 400 },
    );
  }

  try {
    const container = await createInstagramContainer(imageUrl, caption);
    if (!container.id) {
      return NextResponse.json(
        { error: "Container creation failed", detail: container },
        { status: 500 },
      );
    }
    const published = await publishInstagramContainer(container.id);
    if (!published.id) {
      return NextResponse.json(
        { error: "Publish failed", detail: published },
        { status: 500 },
      );
    }
    return NextResponse.json({ success: true, postId: published.id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
