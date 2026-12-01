"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Star, ChevronDown, ChevronRight, RefreshCw, Loader2 } from "lucide-react";

type ProjectAsset = {
  id: string;
  publicId: string;
  secureUrl: string;
  alt: string | null;
  title: string | null;
  kind: "IMAGE" | "VIDEO";
  isCategoryHero: boolean;
  // Sprint 21.25 diagnostic
  primaryServiceSlug?: string | null;
  published?: boolean;
};

type ProjectItem = {
  id: string;
  slug: string;
  title: string;
  areaSlug: string | null;
  location: string | null;
  published: boolean;
  status: string;
  coverAssetId: string | null;
  updatedAt: string;
  assets: ProjectAsset[];
  // Sprint 21.9 — admin-only labels
  internalTitle?: string | null;
  internalClient?: string | null;
  internalAddress?: string | null;
};

type Group = {
  serviceSlug: string | null;
  label: string;
  projects: ProjectItem[];
};

/**
 * Projects grouped by category, with search + collapse + inline cover
 * swapper. Everything the admin needs to find a project and change its
 * lead photo in one or two clicks.
 *
 * Sprint 21.6.
 */
export default function ProjectsByCategoryClient({ groups }: { groups: Group[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [bulkSyncing, setBulkSyncing] = useState(false);
  const [bulkResult, setBulkResult] = useState<string | null>(null);

  async function runBulkSync() {
    if (
      !window.confirm(
        "This rewrites every linked photo on every Project so their service, area, and location match the Project's. Fixes 'category page can't find my project' bugs. Runs ONCE, takes about a minute for a few dozen projects. Continue?",
      )
    )
      return;
    setBulkSyncing(true);
    setBulkResult(null);
    try {
      const res = await fetch("/api/admin/projects/sync-all-asset-tags", {
        method: "POST",
      });
      const data = (await res.json()) as {
        ok: boolean;
        totalProjectsScanned?: number;
        totalProjectsUpdated?: number;
        totalAssetsUpdated?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setBulkResult(data.error || `HTTP ${res.status}`);
      } else {
        setBulkResult(
          `Done. Synced ${data.totalAssetsUpdated ?? 0} photo${
            data.totalAssetsUpdated === 1 ? "" : "s"
          } across ${data.totalProjectsUpdated ?? 0} project${
            data.totalProjectsUpdated === 1 ? "" : "s"
          }. Refresh /categories pages to verify.`,
        );
        router.refresh();
      }
    } catch (err) {
      setBulkResult(err instanceof Error ? err.message : "Bulk sync failed");
    } finally {
      setBulkSyncing(false);
    }
  }

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        projects: g.projects.filter((p) => {
          const hay = [
            p.title,
            p.slug,
            p.location ?? "",
            p.areaSlug ?? "",
            // Sprint 21.9 — admin search matches client name, address, internal label
            p.internalTitle ?? "",
            p.internalClient ?? "",
            p.internalAddress ?? "",
          ]
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        }),
      }))
      .filter((g) => g.projects.length > 0);
  }, [groups, query]);

  function toggle(key: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  // Count totals
  const totalProjects = groups.reduce((n, g) => n + g.projects.length, 0);
  const filteredTotal = filteredGroups.reduce((n, g) => n + g.projects.length, 0);

  return (
    <div className="mt-6">
      {/* Sprint 21.23: bulk sync button + result banner */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-navy/30 bg-navy/5 p-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-charcoal">
            One-shot repair for &quot;my project isn&apos;t on /categories&quot; bugs
          </p>
          <p className="mt-0.5 text-xs text-gray-mid">
            Rewrites every linked photo&apos;s service, area, and location to match each Project. Safe
            to run any time — idempotent.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void runBulkSync()}
          disabled={bulkSyncing}
          className="inline-flex items-center gap-2 rounded-lg bg-navy px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
        >
          {bulkSyncing ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Syncing all projects...
            </>
          ) : (
            <>
              <RefreshCw className="h-3.5 w-3.5" />
              ↻ Sync all projects now
            </>
          )}
        </button>
      </div>
      {bulkResult && (
        <div
          className={`mb-4 rounded-lg p-3 text-sm ${
            bulkResult.startsWith("Done.")
              ? "bg-green-50 text-green-800"
              : "border border-red/30 bg-red/5 text-red"
          }`}
        >
          {bulkResult}
        </div>
      )}

      {/* Search bar */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-mid" />
        <input
          type="text"
          placeholder="Search by project name, client, address, location... (admin-only fields included)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-white pl-10 pr-3 py-2.5 text-sm"
        />
      </div>

      <div className="mb-3 text-xs text-gray-mid">
        {query
          ? `${filteredTotal} of ${totalProjects} projects matching "${query}"`
          : `${totalProjects} projects across ${groups.length} categories`}
      </div>

      {filteredGroups.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-mid">
          No projects match that search.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredGroups.map((group) => {
            const key = group.serviceSlug ?? "_unassigned";
            const isCollapsed = collapsed.has(key);
            return (
              <section
                key={key}
                className="overflow-hidden rounded-xl border border-gray-200 bg-white"
              >
                <button
                  type="button"
                  onClick={() => toggle(key)}
                  className="flex w-full items-center justify-between bg-cream px-4 py-3 text-left hover:bg-gray-warm"
                >
                  <div className="flex items-center gap-2">
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-gray-mid" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-gray-mid" />
                    )}
                    <h2 className="font-display text-lg text-charcoal">
                      {group.label}
                    </h2>
                    <span className="rounded-full border border-gray-300 bg-white px-2 py-0.5 text-[10px] uppercase tracking-wider text-gray-mid">
                      {group.projects.length}
                    </span>
                  </div>
                  {group.serviceSlug && (
                    <Link
                      href={`/categories/${group.serviceSlug}`}
                      target="_blank"
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs text-red hover:underline"
                    >
                      View on site ↗
                    </Link>
                  )}
                </button>

                {!isCollapsed && (
                  <div className="divide-y divide-gray-100">
                    {group.projects.map((project) => (
                      <ProjectRow
                        key={project.id}
                        project={project}
                        serviceSlug={group.serviceSlug}
                        onChange={() => router.refresh()}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Single project row ───────────────────────────────────────────
function ProjectRow({
  project,
  serviceSlug,
  onChange,
}: {
  project: ProjectItem;
  serviceSlug: string | null;
  onChange: () => void;
}) {
  const [coverAssetId, setCoverAssetId] = useState(project.coverAssetId);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const coverAsset =
    project.assets.find((a) => a.id === coverAssetId) ?? project.assets[0];

  async function pickCover(assetId: string) {
    setBusy(assetId);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/assets/${assetId}/set-hero`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "project", projectId: project.id }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setMessage(json.error || `HTTP ${res.status}`);
      } else {
        setCoverAssetId(assetId);
        setMessage("New lead photo set.");
        onChange();
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  async function pinCategoryHero(assetId: string) {
    if (!serviceSlug) return;
    setBusy(`cat:${assetId}`);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/assets/${assetId}/set-hero`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "category", serviceSlug }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setMessage(json.error || `HTTP ${res.status}`);
      } else {
        setMessage(`Pinned as hero on /categories/${serviceSlug}.`);
        onChange();
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  async function syncThis() {
    setBusy("sync");
    setMessage(null);
    try {
      const res = await fetch(
        `/api/admin/projects/${project.id}/sync-asset-tags`,
        { method: "POST" },
      );
      const json = (await res.json()) as {
        ok: boolean;
        updated?: number;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setMessage(json.error || `HTTP ${res.status}`);
      } else {
        setMessage(
          `Synced ${json.updated ?? 0} photo${
            json.updated === 1 ? "" : "s"
          } to category "${serviceSlug}". Refresh /categories/${serviceSlug}.`,
        );
        onChange();
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setBusy(null);
    }
  }

  // Sprint 21.25: diagnostic flags — what's wrong with this project?
  const mismatchedAssets = project.assets.filter(
    (a) =>
      serviceSlug &&
      a.primaryServiceSlug !== undefined &&
      a.primaryServiceSlug !== serviceSlug,
  );
  const unpublishedAssets = project.assets.filter(
    (a) => a.published === false,
  );
  const hasMismatch = mismatchedAssets.length > 0;
  const hasUnpublished = unpublishedAssets.length > 0;

  return (
    <div className="p-4">
      <div className="flex items-start gap-4">
        {/* Current cover thumb */}
        {coverAsset ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverAsset.secureUrl}
            alt={coverAsset.alt ?? project.title}
            className="h-20 w-20 flex-shrink-0 rounded-md object-cover sm:h-24 sm:w-24"
            loading="lazy"
          />
        ) : (
          <div className="h-20 w-20 flex-shrink-0 rounded-md bg-cream sm:h-24 sm:w-24" />
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-charcoal">{project.title}</h3>
                {/* Sprint 21.25: diagnostic chips — shout when the project
                    won't show on /categories/<service> and tell admin why. */}
                {hasMismatch && (
                  <button
                    type="button"
                    onClick={() => void syncThis()}
                    disabled={busy !== null}
                    title={`${mismatchedAssets.length} photo${
                      mismatchedAssets.length === 1 ? " is" : "s are"
                    } tagged as the wrong service — click to fix.`}
                    className="inline-flex items-center gap-1 rounded-full bg-yellow-100 px-2 py-0.5 text-[10px] font-bold text-yellow-900 ring-1 ring-yellow-300 hover:bg-yellow-200 disabled:opacity-60"
                  >
                    {busy === "sync"
                      ? "SYNCING…"
                      : `⚠ ${mismatchedAssets.length} MISMATCH · FIX`}
                  </button>
                )}
                {hasUnpublished && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-red/10 px-2 py-0.5 text-[10px] font-bold text-red ring-1 ring-red/30"
                    title={`${unpublishedAssets.length} linked photo${
                      unpublishedAssets.length === 1 ? " is" : "s are"
                    } unpublished — Save the project to auto-publish them.`}
                  >
                    ⚠ {unpublishedAssets.length} UNPUBLISHED
                  </span>
                )}
              </div>
              {/* Sprint 21.9 — admin-only labels, shown on a locked chip row */}
              {(project.internalTitle || project.internalClient || project.internalAddress) && (
                <div className="mt-1 flex flex-wrap gap-1 text-[11px] text-gray-mid">
                  <span className="inline-flex items-center gap-1 rounded bg-navy/10 px-1.5 py-0.5 font-semibold uppercase tracking-wider text-navy">
                    <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" aria-hidden="true">
                      <path d="M12 2a5 5 0 00-5 5v3H6a2 2 0 00-2 2v9a2 2 0 002 2h12a2 2 0 002-2v-9a2 2 0 00-2-2h-1V7a5 5 0 00-5-5zm-3 8V7a3 3 0 016 0v3H9z"/>
                    </svg>
                    Admin
                  </span>
                  {project.internalTitle && (
                    <span className="font-medium text-charcoal">{project.internalTitle}</span>
                  )}
                  {project.internalClient && <span>· {project.internalClient}</span>}
                  {project.internalAddress && <span>· {project.internalAddress}</span>}
                </div>
              )}
              <div className="mt-1 flex flex-wrap gap-2 text-xs text-gray-mid">
                <span>{project.assets.length} photos</span>
                {project.location && <span>· {project.location}</span>}
                {project.areaSlug && <span>· {project.areaSlug.replace(/-/g, " ")}</span>}
                {!project.published && (
                  <span className="rounded-full bg-yellow-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-yellow-800">
                    Draft
                  </span>
                )}
              </div>
            </div>
            <div className="flex-shrink-0 space-x-2 text-xs">
              <Link
                href={`/admin/projects/${project.id}/edit`}
                className="font-semibold text-red hover:underline"
              >
                Edit
              </Link>
              <span className="text-gray-300">·</span>
              <Link
                href={`/projects/${project.slug}`}
                target="_blank"
                className="text-gray-mid hover:text-red hover:underline"
              >
                View ↗
              </Link>
            </div>
          </div>

          {/* Photo strip for cover picking */}
          {project.assets.length > 1 && (
            <div className="mt-3">
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-mid">
                Tap a photo to make it the LEAD / project cover
                {serviceSlug && " — or ⭐ to make it the category hero"}
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {project.assets.map((asset) => {
                  const isCover = asset.id === coverAssetId;
                  const isSaving = busy === asset.id;
                  const isCatSaving = busy === `cat:${asset.id}`;
                  return (
                    <div key={asset.id} className="relative flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => void pickCover(asset.id)}
                        disabled={isSaving || busy !== null}
                        className={`relative block h-16 w-16 overflow-hidden rounded border-2 transition ${
                          isCover
                            ? "border-red shadow-sm"
                            : "border-transparent hover:border-gray-300"
                        } ${isSaving ? "opacity-60" : ""}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={asset.secureUrl}
                          alt={asset.alt ?? ""}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                        {isCover && (
                          <div className="absolute inset-0 flex items-center justify-center bg-red/30">
                            <Star className="h-5 w-5 fill-white text-white" />
                          </div>
                        )}
                        {asset.isCategoryHero && (
                          <div className="absolute right-0 top-0 rounded-bl bg-red px-1 py-0.5 text-[8px] font-bold text-white">
                            ⭐
                          </div>
                        )}
                      </button>
                      {serviceSlug && !asset.isCategoryHero && (
                        <button
                          type="button"
                          onClick={() => void pinCategoryHero(asset.id)}
                          disabled={busy !== null}
                          title="Pin as category hero"
                          className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-gray-300 bg-white px-1.5 py-0.5 text-[8px] font-bold text-gray-mid shadow-sm hover:border-red hover:text-red disabled:opacity-60"
                        >
                          {isCatSaving ? "..." : "⭐"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {message && (
            <div className="mt-2 text-xs text-gray-mid">{message}</div>
          )}
        </div>
      </div>
    </div>
  );
}
