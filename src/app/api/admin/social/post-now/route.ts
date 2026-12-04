import { NextResponse } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";
import { SOCIAL_ENABLED } from "@/lib/social/config";
import {
  createInstagramContainer,
  publishInstagramContainer,
  publishInstagramCarousel,
  postToFacebook,
} from "@/lib/social/meta";
import { createPin } from "@/lib/social/pinterest";
import {
  postWithRetry,
  alertSocialFailure,
  recordPostAttempt,
} from "@/lib/social/postWithRetry";

/**
 * POST /api/admin/social/post-now
 *   Immediately posts the selected content to each chosen platform
 *   with retry logic (3 total attempts). On final failure: email
 *   notification to Tyler + leaves a ScheduledPost row in status
 *   "failed" for manual retry from /admin/social.
 *
 * Body:
 *   {
 *     projectId?: string,
 *     projectTitle: string,
 *     projectUrl: string,                       // for Pinterest "link"
 *     leadAssetId: string,                      // hero photo asset
 *     extraAssetIds?: string[],                 // IG/FB carousel extras
 *     platforms: {
 *       instagram?: { caption, hashtags },
 *       facebook?:  { caption, hashtags },
 *       pinterest?: { caption, hashtags, boardName }
 *     }
 *   }
 *
 * Sprint 21.36 — Phase 2.
 */

type Body = {
  projectId?: string;
  projectTitle: string;
  projectUrl: string;
  leadAssetId: string;
  extraAssetIds?: string[];
  platforms?: {
    instagram?: { caption: string; hashtags?: string };
    facebook?: { caption: string; hashtags?: string };
    pinterest?: { caption: string; hashtags?: string; boardName?: string };
  };
};

type PlatformOutcome = {
  platform: string;
  ok: boolean;
  postId: string | null;
  attempts: number;
  error: string | null;
};

export async function POST(request: Request) {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  const body = (await request.json().catch(() => ({}))) as Body;
  const {
    projectId,
    projectTitle,
    projectUrl,
    leadAssetId,
    extraAssetIds = [],
    platforms = {},
  } = body;

  if (!projectTitle || !leadAssetId) {
    return NextResponse.json(
      { ok: false, error: "projectTitle and leadAssetId required" },
      { status: 400 },
    );
  }
  if (!platforms.instagram && !platforms.facebook && !platforms.pinterest) {
    return NextResponse.json(
      { ok: false, error: "At least one platform must be included" },
      { status: 400 },
    );
  }

  // Resolve asset URLs. Lead first, then extras — order matters for IG carousel.
  const assetIds = [leadAssetId, ...extraAssetIds];
  const assets = await db.asset.findMany({
    where: { id: { in: assetIds } },
    select: { id: true, secureUrl: true },
  });
  const urlById = new Map(assets.map((a) => [a.id, a.secureUrl]));
  const urls = assetIds
    .map((id) => urlById.get(id))
    .filter((u): u is string => Boolean(u));

  if (urls.length === 0) {
    return NextResponse.json(
      { ok: false, error: "No published asset URLs found for the given ids" },
      { status: 400 },
    );
  }
  const leadUrl = urls[0];

  const outcomes: PlatformOutcome[] = [];

  // ── Instagram ────────────────────────────────────────────────
  if (platforms.instagram) {
    if (!SOCIAL_ENABLED.instagram) {
      outcomes.push({
        platform: "instagram",
        ok: false,
        postId: null,
        attempts: 0,
        error: "Instagram not configured",
      });
    } else {
      const fullCaption = platforms.instagram.hashtags
        ? `${platforms.instagram.caption}\n\n${platforms.instagram.hashtags}`
        : platforms.instagram.caption;
      const result = await postWithRetry(async () => {
        if (urls.length > 1) {
          return publishInstagramCarousel(urls, fullCaption);
        }
        const container = await createInstagramContainer(leadUrl, fullCaption);
        if (!container.id) {
          throw new Error(
            `Container failed: ${container.error?.message ?? "unknown"}`,
          );
        }
        return publishInstagramContainer(container.id);
      });
      const row = await recordPostAttempt({
        projectId,
        platform: "instagram",
        caption: platforms.instagram.caption,
        hashtags: platforms.instagram.hashtags,
        mediaAssetIds: assetIds,
        status: result.ok ? "posted" : "failed",
        postedAt: result.ok ? new Date() : null,
        postId: result.postId,
        errorMessage: result.lastError,
      });
      if (!result.ok) {
        await alertSocialFailure({
          platform: "Instagram",
          projectTitle,
          lastError: result.lastError,
          scheduledPostId: row.id,
        });
      }
      outcomes.push({
        platform: "instagram",
        ok: result.ok,
        postId: result.postId,
        attempts: result.attempts,
        error: result.lastError,
      });
    }
  }

  // ── Facebook ────────────────────────────────────────────────
  if (platforms.facebook) {
    if (!SOCIAL_ENABLED.facebook) {
      outcomes.push({
        platform: "facebook",
        ok: false,
        postId: null,
        attempts: 0,
        error: "Facebook not configured",
      });
    } else {
      const fullCaption = platforms.facebook.hashtags
        ? `${platforms.facebook.caption}\n\n${platforms.facebook.hashtags}`
        : platforms.facebook.caption;
      const result = await postWithRetry(() => postToFacebook(fullCaption, leadUrl));
      const row = await recordPostAttempt({
        projectId,
        platform: "facebook",
        caption: platforms.facebook.caption,
        hashtags: platforms.facebook.hashtags,
        mediaAssetIds: [leadAssetId],
        status: result.ok ? "posted" : "failed",
        postedAt: result.ok ? new Date() : null,
        postId: result.postId,
        errorMessage: result.lastError,
      });
      if (!result.ok) {
        await alertSocialFailure({
          platform: "Facebook",
          projectTitle,
          lastError: result.lastError,
          scheduledPostId: row.id,
        });
      }
      outcomes.push({
        platform: "facebook",
        ok: result.ok,
        postId: result.postId,
        attempts: result.attempts,
        error: result.lastError,
      });
    }
  }

  // ── Pinterest ───────────────────────────────────────────────
  if (platforms.pinterest) {
    if (!SOCIAL_ENABLED.pinterest) {
      outcomes.push({
        platform: "pinterest",
        ok: false,
        postId: null,
        attempts: 0,
        error: "Pinterest not configured",
      });
    } else {
      const boardName = platforms.pinterest.boardName;
      const boardRow = boardName
        ? await db.pinterestBoard.findFirst({ where: { name: boardName } })
        : null;
      if (!boardRow) {
        outcomes.push({
          platform: "pinterest",
          ok: false,
          postId: null,
          attempts: 0,
          error: `Pinterest board "${boardName}" not found`,
        });
      } else {
        const fullCaption = platforms.pinterest.hashtags
          ? `${platforms.pinterest.caption}\n\n${platforms.pinterest.hashtags}`
          : platforms.pinterest.caption;
        const result = await postWithRetry(() =>
          createPin({
            boardId: boardRow.boardId,
            title: projectTitle.slice(0, 100),
            description: fullCaption.slice(0, 500),
            imageUrl: leadUrl,
            link: projectUrl,
            altText: projectTitle,
          }),
        );
        const row = await recordPostAttempt({
          projectId,
          platform: "pinterest",
          caption: platforms.pinterest.caption,
          hashtags: platforms.pinterest.hashtags,
          mediaAssetIds: [leadAssetId],
          boardName: boardRow.boardId,
          status: result.ok ? "posted" : "failed",
          postedAt: result.ok ? new Date() : null,
          postId: result.postId,
          errorMessage: result.lastError,
        });
        if (!result.ok) {
          await alertSocialFailure({
            platform: "Pinterest",
            projectTitle,
            lastError: result.lastError,
            scheduledPostId: row.id,
          });
        }
        outcomes.push({
          platform: "pinterest",
          ok: result.ok,
          postId: result.postId,
          attempts: result.attempts,
          error: result.lastError,
        });
      }
    }
  }

  const allOk = outcomes.every((o) => o.ok);
  return NextResponse.json({ ok: allOk, outcomes });
}
