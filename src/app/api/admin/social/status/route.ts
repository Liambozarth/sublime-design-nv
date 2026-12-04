import { NextResponse } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";
import { SOCIAL_ENABLED } from "@/lib/social/config";

/**
 * GET /api/admin/social/status
 *   Returns connection state per platform.
 *     connected   — env vars present (or OAuth token valid) and
 *                   usable for posting right now.
 *     setupHint   — one-sentence next step if not connected.
 *     setupUrl    — where to go to finish setup.
 *
 * Powers the "Social Accounts" status card so Tyler can see at a
 * glance what still needs credentials.
 *
 * Sprint 21.36.
 */
export async function GET() {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();

  // OAuth-based accounts stored in DB (currently used by the Social
  // Queue scheduler; shown here so the two paths agree).
  const dbAccounts = await db.socialAccount
    .findMany({ select: { platform: true, connected: true, accountName: true } })
    .catch(() => []);
  const dbByPlatform = new Map(dbAccounts.map((a) => [a.platform, a]));

  function hint(platform: "instagram" | "facebook" | "pinterest" | "youtube") {
    switch (platform) {
      case "instagram":
        return {
          hint:
            "Needs FACEBOOK_APP_ID, FACEBOOK_PAGE_ACCESS_TOKEN, and INSTAGRAM_ACCOUNT_ID in Vercel env vars.",
          setupUrl: "/admin/social?tab=settings",
        };
      case "facebook":
        return {
          hint:
            "Needs FACEBOOK_APP_ID and FACEBOOK_PAGE_ACCESS_TOKEN in Vercel env vars, then connect the Facebook Page.",
          setupUrl: "/admin/social?tab=settings",
        };
      case "pinterest":
        return {
          hint:
            "Needs PINTEREST_APP_ID and PINTEREST_APP_SECRET, then OAuth connect in /admin/social/pinterest.",
          setupUrl: "/admin/social/pinterest",
        };
      case "youtube":
        return {
          hint:
            "Needs YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET; posting path not yet built.",
          setupUrl: "/admin/social?tab=settings",
        };
    }
  }

  const platforms = (["instagram", "facebook", "pinterest", "youtube"] as const).map(
    (p) => {
      const envReady =
        p === "instagram" || p === "facebook"
          ? SOCIAL_ENABLED[p]
          : p === "pinterest"
            ? SOCIAL_ENABLED.pinterest
            : // YouTube posting not built yet — we only check creds.
              Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET);
      const dbAccount = dbByPlatform.get(p);
      const dbConnected = dbAccount?.connected === true;
      const connected = envReady || dbConnected;
      const h = hint(p);
      return {
        platform: p,
        label:
          p === "instagram"
            ? "Instagram"
            : p === "facebook"
              ? "Facebook"
              : p === "pinterest"
                ? "Pinterest"
                : "YouTube",
        connected,
        envReady,
        oauthConnected: dbConnected,
        accountName: dbAccount?.accountName ?? null,
        hint: connected ? null : h?.hint ?? null,
        setupUrl: h?.setupUrl ?? "/admin/social?tab=settings",
      };
    },
  );

  return NextResponse.json({ ok: true, platforms });
}
