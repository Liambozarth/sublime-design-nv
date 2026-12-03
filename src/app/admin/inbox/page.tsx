import Link from "next/link";
import { ClipboardCheck, Film, Star, Users } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPendingReviewCount } from "@/lib/clientReviews.server";

export const dynamic = "force-dynamic";

/**
 * /admin/inbox — one tabbed landing for everything that lands in
 * Brandon's lap: photo review, client reviews, client intakes,
 * media manager.
 *
 * Each tab is a lightweight gate that forwards to the existing
 * dedicated page via an iframe — Sprint 21.35 keeps the existing
 * pages fully functional and just gives Brandon one URL + one
 * sidebar entry that drives them all.
 *
 * Sprint 21.35.
 */

type TabKey = "photo-review" | "client-reviews" | "client-intakes" | "media";

const TABS: Array<{
  key: TabKey;
  label: string;
  href: string; // inner page URL
  icon: React.ElementType;
}> = [
  { key: "photo-review", label: "Photo Review", href: "/admin/review", icon: ClipboardCheck },
  { key: "client-reviews", label: "Client Reviews", href: "/admin/reviews", icon: Star },
  { key: "client-intakes", label: "Client Intakes", href: "/dashboard/leads", icon: Users },
  { key: "media", label: "Media Manager", href: "/admin/media", icon: Film },
];

export default async function AdminInboxPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireAdmin("/admin/inbox");

  const sp = await searchParams;
  const activeKey = (TABS.find((t) => t.key === sp.tab)?.key ??
    "photo-review") as TabKey;

  // Pending counts for each tab's chip
  const [pendingPhotoReview, pendingClientReview, pendingIntakes] =
    await Promise.all([
      db.asset
        .count({ where: { reviewStatus: "PENDING" } })
        .catch(() => 0),
      getPendingReviewCount().catch(() => 0),
      db.lead
        .count({ where: { status: "NEW" } })
        .catch(() => 0),
    ]);

  const counts: Record<TabKey, number | null> = {
    "photo-review": pendingPhotoReview,
    "client-reviews": pendingClientReview,
    "client-intakes": pendingIntakes,
    media: null,
  };

  const activeTab = TABS.find((t) => t.key === activeKey)!;

  return (
    <main className="bg-cream pb-16 pt-6 md:pt-8">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl text-charcoal md:text-4xl">Inbox</h1>
            <p className="mt-1 text-sm text-gray-mid">
              Everything that needs your attention, in one place.
            </p>
          </div>
          <Link
            href={activeTab.href}
            target="_blank"
            rel="noopener"
            className="font-ui rounded-sm border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-charcoal hover:border-red hover:text-red"
          >
            Open {activeTab.label} full-screen ↗
          </Link>
        </div>

        {/* Tab bar */}
        <div
          role="tablist"
          aria-label="Inbox sections"
          className="mt-6 flex flex-wrap gap-2 border-b border-gray-200 pb-3"
        >
          {TABS.map((tab) => {
            const isActive = tab.key === activeKey;
            const count = counts[tab.key];
            const Icon = tab.icon;
            return (
              <Link
                key={tab.key}
                href={`/admin/inbox?tab=${tab.key}`}
                role="tab"
                aria-selected={isActive}
                className={`font-ui inline-flex items-center gap-2 rounded-sm px-3.5 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? "bg-charcoal text-white"
                    : "border border-gray-300 bg-white text-charcoal hover:border-red hover:text-red"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {count && count > 0 ? (
                  <span
                    className={`flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                      isActive ? "bg-white text-charcoal" : "bg-red text-white"
                    }`}
                  >
                    {count}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>

        {/* Embedded tab content */}
        <div className="mt-4 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <iframe
            key={activeTab.key}
            src={activeTab.href}
            title={activeTab.label}
            className="h-[calc(100vh-280px)] w-full"
          />
        </div>
      </div>
    </main>
  );
}
