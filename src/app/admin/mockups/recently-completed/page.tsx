import { requireAdmin } from "@/lib/auth";
import RecentlyCompletedMockup from "@/components/admin/mockups/RecentlyCompletedMockup";

export default async function RecentlyCompletedMockupPage() {
  await requireAdmin("/admin/mockups/recently-completed");
  return <RecentlyCompletedMockup />;
}
