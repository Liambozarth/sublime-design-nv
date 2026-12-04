import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { db } from "@/lib/db";
import { getPendingReviewCount } from "@/lib/clientReviews.server";

/**
 * TodayFocusCard — one simple "here's what needs you right now" strip.
 *
 * Shows at most 4 items. Zero-states collapse into a single "You're
 * clear" line. Not a replacement for the full dashboard — just the
 * thing Brandon glances at when he opens /admin.
 *
 * Sprint 21.37.
 */
export default async function TodayFocusCard() {
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [staleLeadCount, pendingPhotoReview, pendingClientReview, pendingBlog] =
    await Promise.all([
      // Open leads that haven't been touched in 24h+
      db.lead
        .count({
          where: {
            status: "NEW",
            createdAt: { lt: twentyFourHoursAgo },
          },
        })
        .catch(() => 0),
      db.asset
        .count({ where: { reviewStatus: "PENDING", published: false } })
        .catch(() => 0),
      getPendingReviewCount().catch(() => 0),
      db.blogPost
        .count({ where: { status: "PENDING_REVIEW" } })
        .catch(() => 0),
    ]);

  const items = [
    {
      count: staleLeadCount,
      label: "lead",
      pluralLabel: "leads",
      action: "waiting over 24 hours",
      href: "/admin/leads",
    },
    {
      count: pendingPhotoReview,
      label: "photo",
      pluralLabel: "photos",
      action: "to approve",
      href: "/admin/review",
    },
    {
      count: pendingClientReview,
      label: "client review",
      pluralLabel: "client reviews",
      action: "to approve",
      href: "/admin/reviews",
    },
    {
      count: pendingBlog,
      label: "blog post",
      pluralLabel: "blog posts",
      action: "waiting for Tyler",
      href: "/admin/blog/review",
    },
  ].filter((i) => i.count > 0);

  if (items.length === 0) {
    return (
      <div className="mb-4 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white">
          <Check className="h-4 w-4" />
        </span>
        <p className="font-ui text-sm font-semibold text-emerald-900">
          You&apos;re clear — nothing needs you right now.
        </p>
      </div>
    );
  }

  return (
    <div className="mb-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <p className="font-ui text-xs uppercase tracking-widest text-gray-mid">
        Today
      </p>
      <ul className="mt-3 divide-y divide-gray-100">
        {items.map((it) => (
          <li key={it.href}>
            <Link
              href={it.href}
              className="group flex items-center justify-between py-3 transition-colors hover:text-red"
            >
              <span className="font-ui text-sm text-charcoal group-hover:text-red">
                <span className="font-bold text-red">{it.count}</span>{" "}
                {it.count === 1 ? it.label : it.pluralLabel} {it.action}
              </span>
              <ArrowRight className="h-4 w-4 flex-shrink-0 text-gray-400 group-hover:text-red" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
