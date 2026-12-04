import Link from "next/link";

import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLeadSummary, listLeads } from "@/lib/leads";
import {
  listAdminProjects,
  listRenderableOrphanAssets,
  listUploadBatchSummaries,
} from "@/lib/projectRecords.server";
import TodayFocusCard from "@/components/admin/TodayFocusCard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireAdmin("/admin");

  const [uploadBatches, unlinkedPhotos, projects, leadSummary, recentLeads, pendingReview, latestPendingBatch] =
    await Promise.all([
      listUploadBatchSummaries({ uploadedSince: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }),
      listRenderableOrphanAssets({
        linked: false,
        uploadedSince: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
      }),
      listAdminProjects(),
      getLeadSummary(),
      listLeads({ status: "ACTIVE", take: 5 }),
      // Sprint 21.18: photos sitting in review, unpublished, waiting for
      // Project assignment — the state Brandon kept losing track of.
      db.asset.count({
        where: { reviewStatus: "PENDING", published: false },
      }).catch(() => 0),
      // Most recent batch with pending siblings, for the one-tap Batch Publish link.
      db.asset
        .findFirst({
          where: { reviewStatus: "PENDING", published: false, uploadBatchId: { not: null } },
          orderBy: { createdAt: "desc" },
          select: { uploadBatchId: true },
        })
        .catch(() => null),
    ]);

  const draftProjects = projects.filter((project) => project.status === "DRAFT").length;
  const readyProjects = projects.filter((project) => project.status === "READY").length;
  const publishedProjects = projects.filter((project) => project.status === "PUBLISHED").length;
  const recentLeadRows = recentLeads.slice(0, 4);
  const quickActions = [
    {
      href: "/admin/uploads",
      title: "Upload Photos",
      description: "Upload a new batch, review thumbnails, and turn that batch into a project.",
    },
    {
      href: "/admin/photos/unlinked",
      title: "Review Unlinked Photos",
      description: "Fix photos that are visible but still missing project linkage.",
    },
    {
      href: "/admin/projects",
      title: "Manage Projects",
      description: "Edit details, choose covers, reorder photos, and control publishing.",
    },
    {
      href: "/admin/leads",
      title: "Review Leads",
      description: "Follow up on new inquiries, stale leads, and due reminders.",
    },
  ];

  return (
    <main className="bg-cream px-4 pb-16 pt-8 md:px-8">
      <div className="mx-auto max-w-7xl">
        <h1 className="mt-4 text-3xl text-charcoal md:text-4xl">Dashboard</h1>

        {/* Sprint 21.37 — Today focus card. Simple summary of what
            needs you right now; collapses to "You're clear" when
            nothing's pending. */}
        <div className="mt-5">
          <TodayFocusCard />
        </div>

        {/* Sprint 21.18: Pending-review banner. Makes PENDING photos
            impossible to miss — they're not lost, just waiting to be
            turned into a Project. */}
        {pendingReview > 0 ? (
          <div className="mb-4 overflow-hidden rounded-xl border-2 border-red bg-red p-4 text-white shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-ui text-base font-bold">
                  ⚡ {pendingReview} photo{pendingReview === 1 ? "" : "s"} waiting in review
                </p>
                <p className="mt-1 font-ui text-sm text-white/90">
                  {pendingReview === 1
                    ? "One photo is uploaded but not yet published or assigned to a project."
                    : `${pendingReview} photos are uploaded but not yet published or assigned to a project.`}
                  {" "}They&apos;re safe — just need to be turned into Projects to show on the site.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {latestPendingBatch?.uploadBatchId ? (
                  <Link
                    href={`/admin/batches/${latestPendingBatch.uploadBatchId}/publish`}
                    className="font-ui inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-red shadow transition hover:bg-cream"
                  >
                    ★ Publish latest batch →
                  </Link>
                ) : null}
                <Link
                  href="/admin/review"
                  className="font-ui inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/50 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  Open Review Queue
                </Link>
              </div>
            </div>
          </div>
        ) : null}

        <div className="grid gap-3 md:grid-cols-4">
          <div className="rounded-xl border border-gray-warm bg-white px-4 py-3 shadow-sm">
            <p className="font-ui text-xs uppercase tracking-[0.18em] text-gray-mid">Recent upload batches</p>
            <p className="mt-2 text-3xl text-charcoal">{uploadBatches.length}</p>
            <p className="mt-1 text-sm text-gray-mid">Last 7 days</p>
          </div>
          <Link
            href="/admin/review"
            className={`block rounded-xl border px-4 py-3 shadow-sm transition ${
              pendingReview > 0
                ? "border-red/40 bg-red/5 hover:border-red"
                : "border-gray-warm bg-white hover:border-red"
            }`}
          >
            <p className="font-ui text-xs uppercase tracking-[0.18em] text-gray-mid">
              Photos in Review
            </p>
            <p
              className={`mt-2 text-3xl ${
                pendingReview > 0 ? "font-bold text-red" : "text-charcoal"
              }`}
            >
              {pendingReview}
            </p>
            <p className="mt-1 text-sm text-gray-mid">
              {pendingReview === 0
                ? "Nothing waiting."
                : `${unlinkedPhotos.length} unlinked overall · Tap to review →`}
            </p>
          </Link>
          <div className="rounded-xl border border-gray-warm bg-white px-4 py-3 shadow-sm">
            <p className="font-ui text-xs uppercase tracking-[0.18em] text-gray-mid">Projects</p>
            <p className="mt-2 text-3xl text-charcoal">{projects.length}</p>
            <p className="mt-1 text-sm text-gray-mid">
              {draftProjects} draft, {readyProjects} ready, {publishedProjects} published.
            </p>
          </div>
          <div className="rounded-xl border border-gray-warm bg-white px-4 py-3 shadow-sm">
            <p className="font-ui text-xs uppercase tracking-[0.18em] text-gray-mid">Active leads</p>
            <p className="mt-2 text-3xl text-charcoal">{leadSummary.totalActive}</p>
            <p className="mt-1 text-sm text-gray-mid">
              {leadSummary.newCount} new, {leadSummary.staleCount} stale, {leadSummary.followUpDueCount} due follow-up.
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-gray-warm bg-white p-6 shadow-sm">
            <h2 className="text-2xl text-charcoal">Quick Actions</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {quickActions.map((action) => (
                <Link
                  key={action.href}
                  href={action.href}
                  className="rounded-xl border border-gray-200 bg-cream/40 p-4 transition hover:border-red"
                >
                  <h3 className="text-base text-charcoal">{action.title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-gray-mid">{action.description}</p>
                </Link>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-gray-warm bg-white p-6 shadow-sm">
            <h2 className="text-2xl text-charcoal">Recent Leads</h2>
            <p className="mt-2 font-ui text-sm text-gray-mid">
              A quick check on what still needs a response.
            </p>
            <div className="mt-4 space-y-2.5">
              {recentLeadRows.map((lead) => (
                <div key={lead.id} className="rounded-lg border border-gray-200 bg-cream/40 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-ui text-sm font-semibold text-charcoal">{lead.name}</p>
                      <p className="mt-0.5 text-xs text-gray-mid">
                        {lead.service || "General inquiry"} • {lead.sourceType || "direct-quote"}
                      </p>
                    </div>
                    <span className="rounded-full border border-gray-200 bg-white px-3 py-1 font-ui text-[10px] uppercase tracking-[0.16em] text-gray-mid">
                      {lead.status.toLowerCase()}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-sm text-gray-mid">{lead.message}</p>
                </div>
              ))}
              {!recentLeadRows.length ? (
                <p className="font-ui text-sm text-gray-mid">No recent leads yet.</p>
              ) : null}
            </div>
            <Link href="/admin/leads" className="mt-4 inline-flex rounded-sm border border-gray-warm px-4 py-2 font-ui text-sm text-charcoal">
              Open Lead Inbox
            </Link>
          </section>
        </div>
      </div>
    </main>
  );
}
