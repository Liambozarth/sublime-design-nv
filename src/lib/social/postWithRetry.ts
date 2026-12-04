import "server-only";
import { Resend } from "resend";
import { getBusinessSettings } from "@/lib/settings";
import { db } from "@/lib/db";

/**
 * Retry wrapper shared by every social platform. Per Brandon's
 * decision: try, retry on failure up to 2 more times (3 total
 * attempts), then alert Tyler via email and leave the scheduled
 * post row in status="failed" so he can retry manually from the
 * Social Queue.
 *
 * Sprint 21.36 — Phase 2.
 */

const MAX_ATTEMPTS = 3; // original + 2 retries
const BACKOFF_MS = [0, 2_000, 5_000];

export type RetryResult = {
  ok: boolean;
  postId: string | null;
  attempts: number;
  lastError: string | null;
};

export async function postWithRetry<T extends { id?: string }>(
  attemptFn: () => Promise<T>,
): Promise<RetryResult> {
  let lastError: string | null = null;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    if (i > 0 && BACKOFF_MS[i]) {
      await new Promise((r) => setTimeout(r, BACKOFF_MS[i]));
    }
    try {
      const result = await attemptFn();
      if (result?.id) {
        return { ok: true, postId: result.id, attempts: i + 1, lastError: null };
      }
      lastError = `No id returned (attempt ${i + 1})`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  return { ok: false, postId: null, attempts: MAX_ATTEMPTS, lastError };
}

/**
 * Email Tyler (and Brandon) when a social post fails all retries.
 */
export async function alertSocialFailure({
  platform,
  projectTitle,
  lastError,
  scheduledPostId,
}: {
  platform: string;
  projectTitle: string;
  lastError: string | null;
  scheduledPostId: string | null;
}) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error(
      "[social] alertSocialFailure: RESEND_API_KEY not set, skipping email",
    );
    return;
  }

  const settings = await getBusinessSettings();
  const resend = new Resend(key);

  // Prefer a dedicated social alert address when it exists; fall back to
  // the business "from" address so somebody still hears about the failure.
  const to = [settings.emailFromAddress];

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL || "https://www.sublimedesignnv.com";
  const queueUrl = `${siteUrl}/admin/social`;

  const subject = `⚠️ Social post failed — ${platform} — ${projectTitle}`;
  const lines = [
    `A social post hit all 3 retry attempts and failed.`,
    ``,
    `Platform:  ${platform}`,
    `Project:   ${projectTitle}`,
    `Last error: ${lastError ?? "(unknown)"}`,
    scheduledPostId ? `Queue row:  ${scheduledPostId}` : "",
    ``,
    `Retry or edit here: ${queueUrl}`,
  ].filter(Boolean);

  try {
    await resend.emails.send({
      from: `${settings.emailFromName} <${settings.emailFromAddress}>`,
      to,
      replyTo: settings.emailReplyTo,
      subject,
      text: lines.join("\n"),
      html: `<pre style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;background:#f5f1e8;padding:16px;border-radius:6px;color:#111;">${lines.map((l) => l.replace(/</g, "&lt;")).join("<br>")}</pre>`,
    });
  } catch (err) {
    console.error("[social] alertSocialFailure email send failed:", err);
  }
}

/**
 * Create / update the ScheduledPost row that mirrors a post attempt.
 * Keeps the Social Queue in sync whether the post went live immediately
 * or is deferred.
 */
export async function recordPostAttempt({
  projectId,
  platform,
  caption,
  hashtags,
  mediaAssetIds,
  boardName,
  scheduledFor,
  status,
  postedAt,
  postId,
  errorMessage,
}: {
  projectId?: string | null;
  platform: string;
  caption: string;
  hashtags?: string | null;
  mediaAssetIds: string[];
  boardName?: string | null;
  scheduledFor?: Date | null;
  status: "pending" | "posted" | "failed";
  postedAt?: Date | null;
  postId?: string | null;
  errorMessage?: string | null;
}) {
  return db.scheduledPost.create({
    data: {
      projectId: projectId ?? null,
      platform,
      caption,
      hashtags: hashtags ?? null,
      mediaAssetIds,
      boardId: boardName ?? null,
      scheduledFor: scheduledFor ?? null,
      status,
      postedAt: postedAt ?? null,
      postId: postId ?? null,
      errorMessage: errorMessage ?? null,
    },
  });
}
