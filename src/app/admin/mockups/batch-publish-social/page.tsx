import { requireAdmin } from "@/lib/auth";
import BatchPublishSocialMockup from "@/components/admin/mockups/BatchPublishSocialMockup";

/**
 * /admin/mockups/batch-publish-social
 *
 * Non-functional preview of the "Share to Social" panel that will
 * live at the bottom of the Batch Publish flow. Brandon reviews
 * this, redlines it, and THEN I wire it up for real.
 *
 * Sprint 21.36.
 */
export default async function BatchPublishSocialMockupPage() {
  await requireAdmin("/admin/mockups/batch-publish-social");
  return <BatchPublishSocialMockup />;
}
