"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  Save,
  Plus,
  X,
  Star,
  Play,
  Search,
  Check,
  Trash2,
  Sparkles,
  Lock,
} from "lucide-react";
import { ACTIVE_SERVICES } from "@/content/services";
import { ADMIN_AREA_CHOICES } from "@/content/areas";

type ProjectAsset = {
  id: string;
  publicId: string;
  secureUrl: string;
  kind: "IMAGE" | "VIDEO";
  alt: string | null;
  title: string | null;
  width: number | null;
  height: number | null;
  primaryServiceSlug: string | null;
  areaSlug: string | null;
  categoryHeroSlug: string | null;
  position?: number;
};

type Project = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  serviceSlug: string | null;
  areaSlug: string | null;
  location: string | null;
  status: string;
  published: boolean;
  coverAssetId: string | null;
  updatedAt: string;
  assets: ProjectAsset[];
  // Sprint 21.9 — admin-only
  internalTitle: string | null;
  internalClient: string | null;
  internalAddress: string | null;
};

type LibraryItem = {
  id: string;
  publicId: string;
  secureUrl: string;
  kind: "IMAGE" | "VIDEO";
  title: string | null;
  alt: string | null;
  width: number | null;
  height: number | null;
  primaryServiceSlug: string | null;
  areaSlug: string | null;
  published: boolean;
  linkedProjectTitle: string | null;
};

function posterUrl(a: { secureUrl: string; kind: string }): string {
  if (a.kind !== "VIDEO") return a.secureUrl;
  return a.secureUrl
    .replace("/video/upload/", "/image/upload/f_auto,q_auto/")
    .replace(/\.(mp4|mov|webm|m4v)$/i, ".jpg");
}

/**
 * ProjectEditorClient — the "edit this project after the fact" screen.
 *
 * Sprint 21.8.
 */
export default function ProjectEditorClient({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Editable state
  const [title, setTitle] = useState("");
  const [serviceSlug, setServiceSlug] = useState("");
  const [areaSlug, setAreaSlug] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [published, setPublished] = useState(true);
  const [assets, setAssets] = useState<ProjectAsset[]>([]);
  const [coverAssetId, setCoverAssetId] = useState<string | null>(null);
  // Sprint 21.9 — admin-only
  const [internalTitle, setInternalTitle] = useState("");
  const [internalClient, setInternalClient] = useState("");
  const [internalAddress, setInternalAddress] = useState("");

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [titleSuggestions, setTitleSuggestions] = useState<string[]>([]);
  const [suggestingDesc, setSuggestingDesc] = useState(false);
  const [descSuggestions, setDescSuggestions] = useState<string[]>([]);
  const [syncingTags, setSyncingTags] = useState(false);

  // Load the project
  const loadProject = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/projects/${projectId}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as { ok: boolean; project?: Project; error?: string };
      if (!res.ok || !data.ok || !data.project) {
        setError(data.error || `HTTP ${res.status}`);
      } else {
        const p = data.project;
        setProject(p);
        setTitle(p.title);
        setServiceSlug(p.serviceSlug ?? "");
        setAreaSlug(p.areaSlug ?? "");
        setLocation(p.location ?? "");
        setDescription(p.description ?? "");
        setPublished(p.published);
        setAssets(p.assets);
        setCoverAssetId(p.coverAssetId);
        setInternalTitle(p.internalTitle ?? "");
        setInternalClient(p.internalClient ?? "");
        setInternalAddress(p.internalAddress ?? "");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  function removeAsset(assetId: string) {
    setAssets((prev) => prev.filter((a) => a.id !== assetId));
    if (coverAssetId === assetId) setCoverAssetId(null);
  }

  function makeCover(assetId: string) {
    setCoverAssetId(assetId);
  }

  function addFromLibrary(items: LibraryItem[]) {
    setAssets((prev) => {
      const existing = new Set(prev.map((p) => p.id));
      const additions: ProjectAsset[] = items
        .filter((i) => !existing.has(i.id))
        .map((i) => ({
          id: i.id,
          publicId: i.publicId,
          secureUrl: i.secureUrl,
          kind: i.kind,
          alt: i.alt,
          title: i.title,
          width: i.width,
          height: i.height,
          primaryServiceSlug: i.primaryServiceSlug,
          areaSlug: i.areaSlug,
          categoryHeroSlug: null,
        }));
      return [...prev, ...additions];
    });
    // Default cover to first asset if none was set
    setCoverAssetId((prev) => prev ?? items[0]?.id ?? null);
    setShowPicker(false);
  }

  async function suggestTitle() {
    setSuggesting(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/admin/projects/${projectId}/suggest-title`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            serviceSlug: serviceSlug || null,
            areaSlug: areaSlug || null,
            location: location.trim() || null,
          }),
        },
      );
      const data = (await res.json()) as {
        ok: boolean;
        title?: string;
        alternates?: string[];
        error?: string;
      };
      if (!res.ok || !data.ok || !data.title) {
        setMessage(data.error || `HTTP ${res.status}`);
      } else {
        setTitle(data.title);
        setTitleSuggestions(data.alternates ?? []);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Suggest failed");
    } finally {
      setSuggesting(false);
    }
  }

  async function suggestDescription() {
    setSuggestingDesc(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/admin/projects/${projectId}/suggest-description`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim() || null,
            serviceSlug: serviceSlug || null,
            areaSlug: areaSlug || null,
            location: location.trim() || null,
          }),
        },
      );
      const data = (await res.json()) as {
        ok: boolean;
        description?: string;
        alternates?: string[];
        error?: string;
      };
      if (!res.ok || !data.ok || !data.description) {
        setMessage(data.error || `HTTP ${res.status}`);
      } else {
        setDescription(data.description);
        setDescSuggestions(data.alternates ?? []);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Suggest failed");
    } finally {
      setSuggestingDesc(false);
    }
  }

  async function syncAssetTags() {
    setSyncingTags(true);
    setMessage(null);
    try {
      // Save first so the Project's current service/area/location are
      // what's on disk when the sync runs.
      await save();
      const res = await fetch(
        `/api/admin/projects/${projectId}/sync-asset-tags`,
        { method: "POST" },
      );
      const data = (await res.json()) as {
        ok: boolean;
        updated?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setMessage(data.error || `HTTP ${res.status}`);
      } else {
        setMessage(
          `Synced ${data.updated} photo${
            data.updated === 1 ? "" : "s"
          } to the project's category. They should now show on /categories/${serviceSlug || "..."}.`,
        );
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncingTags(false);
    }
  }

  async function save() {
    if (!title.trim()) {
      setMessage("Project title is required.");
      return;
    }
    if (assets.length === 0) {
      setMessage("A project needs at least one photo.");
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          serviceSlug: serviceSlug || null,
          areaSlug: areaSlug || null,
          location: location.trim() || null,
          published,
          coverAssetId: coverAssetId || (assets[0]?.id ?? null),
          assetIds: assets.map((a) => a.id),
          internalTitle: internalTitle.trim() || null,
          internalClient: internalClient.trim() || null,
          internalAddress: internalAddress.trim() || null,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMessage(data.error || `HTTP ${res.status}`);
      } else {
        setMessage("Saved.");
        await loadProject();
        router.refresh();
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="mt-20 flex items-center justify-center text-gray-mid">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading project...
      </div>
    );
  }
  if (error || !project) {
    return (
      <div className="mt-10 rounded-xl border border-red/20 bg-red/5 p-8">
        <p className="text-red">{error || "Project not found."}</p>
        <Link
          href="/admin/projects-by-category"
          className="mt-4 inline-block text-sm text-red underline"
        >
          ← Back to projects
        </Link>
      </div>
    );
  }

  const coverAsset = assets.find((a) => a.id === coverAssetId) ?? assets[0] ?? null;

  return (
    <>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Link
            href="/admin/projects-by-category"
            className="text-sm text-gray-mid hover:text-red"
          >
            ← Back to projects
          </Link>
          {/* Sprint 21.10 — private label banner at the top */}
          {(internalTitle || internalClient || internalAddress) && (
            <div className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-lg bg-navy/10 px-3 py-1.5 text-navy">
              <span className="inline-flex items-center gap-1 rounded bg-navy px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                <Lock className="h-2.5 w-2.5" />
                Admin
              </span>
              {internalTitle && (
                <span className="font-semibold text-charcoal">{internalTitle}</span>
              )}
              {internalClient && (
                <span className="text-sm">
                  <span className="text-gray-mid">·</span> {internalClient}
                </span>
              )}
              {internalAddress && (
                <span className="text-sm">
                  <span className="text-gray-mid">·</span> {internalAddress}
                </span>
              )}
            </div>
          )}
          <h1 className="mt-2 truncate text-3xl text-charcoal md:text-4xl">
            {title.trim() || "Untitled Project"}
          </h1>
          <p className="mt-1 text-sm text-gray-mid">
            /projects/{project.slug} · {assets.length} photo{assets.length === 1 ? "" : "s"}
            {!published && (
              <span className="ml-2 rounded-full bg-yellow-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-yellow-800">
                Draft
              </span>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/projects/${project.slug}`}
            target="_blank"
            className="rounded-sm border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-charcoal hover:border-red hover:text-red"
          >
            View on site ↗
          </Link>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* LEFT: hero + photo grid */}
        <div className="lg:col-span-3 space-y-4">
          <div
            className="relative mx-auto overflow-hidden rounded-xl bg-charcoal"
            style={{
              aspectRatio:
                coverAsset?.width && coverAsset?.height
                  ? `${coverAsset.width} / ${coverAsset.height}`
                  : "4 / 3",
              maxHeight: "75vh",
              maxWidth: "100%",
            }}
          >
            {coverAsset ? (
              coverAsset.kind === "VIDEO" ? (
                <video
                  key={coverAsset.id}
                  src={coverAsset.secureUrl}
                  poster={posterUrl(coverAsset)}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={coverAsset.id}
                  src={coverAsset.secureUrl}
                  alt={coverAsset.alt ?? coverAsset.title ?? ""}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-gray-mid">
                No photos
              </div>
            )}
            {coverAsset && (
              <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-red px-3 py-1 text-xs font-bold text-white shadow-md">
                <Star className="h-3.5 w-3.5 fill-white" />
                LEAD / COVER
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-gray-mid">
              Photos in this project ({assets.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowPicker(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-dark"
            >
              <Plus className="h-3.5 w-3.5" />
              Add from library
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
            {assets.map((asset) => {
              const isCover = asset.id === coverAssetId;
              return (
                <div
                  key={asset.id}
                  className={`group relative aspect-square overflow-hidden rounded-lg border-2 transition ${
                    isCover ? "border-red shadow" : "border-transparent"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={posterUrl(asset)}
                    alt={asset.alt ?? ""}
                    className="absolute inset-0 h-full w-full object-cover"
                    loading="lazy"
                  />
                  {asset.kind === "VIDEO" && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 backdrop-blur-sm">
                        <Play className="h-3.5 w-3.5 fill-white text-white" />
                      </div>
                    </div>
                  )}
                  {isCover && (
                    <div className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red text-white shadow">
                      <Star className="h-3 w-3 fill-white" />
                    </div>
                  )}
                  {/* Hover actions */}
                  <div className="absolute inset-0 flex items-end justify-between gap-1 bg-gradient-to-t from-black/70 to-transparent p-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                    {!isCover && (
                      <button
                        type="button"
                        onClick={() => makeCover(asset.id)}
                        title="Make this the lead / cover"
                        className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-charcoal hover:bg-gold"
                      >
                        ★ LEAD
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeAsset(asset.id)}
                      title="Remove from project"
                      className="ml-auto rounded bg-red/90 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-red"
                    >
                      <Trash2 className="inline h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
            {assets.length === 0 && (
              <div className="col-span-full rounded-lg border border-dashed border-gray-300 bg-cream p-8 text-center text-sm text-gray-mid">
                No photos in this project yet. Click &quot;Add from library&quot; to find some.
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: form */}
        <div className="space-y-4 lg:col-span-2">
          {/* Sprint 21.9 — Admin-only fields. Visibly locked / separate from public. */}
          <div className="rounded-xl border-2 border-navy/40 bg-navy/5 p-4">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded bg-navy px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                🔒 Admin Only
              </span>
              <h2 className="font-display text-lg text-charcoal">Private Label</h2>
            </div>
            <p className="mt-1 text-xs text-gray-mid">
              These fields are for your reference — client name, address, nickname. NEVER
              shown on the public site. Fully searchable from the projects list.
            </p>

            <label className="mt-4 block">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-mid">
                Private Name / Nickname
              </span>
              <input
                value={internalTitle}
                onChange={(e) => setInternalTitle(e.target.value)}
                placeholder="e.g., Robertson Kitchen"
                className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="mt-3 block">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-mid">
                Client Name
              </span>
              <input
                value={internalClient}
                onChange={(e) => setInternalClient(e.target.value)}
                placeholder="e.g., Tim & Sarah Robertson"
                className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="mt-3 block">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-mid">
                Job Site Address
              </span>
              <input
                value={internalAddress}
                onChange={(e) => setInternalAddress(e.target.value)}
                placeholder="e.g., 2415 Pine Shadow Dr, Henderson"
                className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h2 className="font-display text-lg text-charcoal">Public Project Details</h2>
            <p className="mt-1 text-xs text-gray-mid">
              These show on the live site.
            </p>

            <div className="mt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-mid">
                  Title (shown on site)
                </span>
                <button
                  type="button"
                  onClick={() => void suggestTitle()}
                  disabled={suggesting}
                  className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-semibold text-red border border-red/30 hover:bg-red/5 disabled:opacity-60"
                  title="Ask AI to draft a title from category + area + location + materials"
                >
                  {suggesting ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Thinking...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3 w-3" />
                      AI suggest
                    </>
                  )}
                </button>
              </div>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., White Oak Faux Beams in Red Rock"
                className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
              />
              {titleSuggestions.length > 0 && (
                <div className="mt-2 space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-mid">
                    Or try one of these:
                  </div>
                  {titleSuggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setTitle(s)}
                      className="block w-full rounded border border-gray-200 bg-cream px-2 py-1.5 text-left text-xs text-charcoal hover:border-red hover:text-red"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <label className="mt-3 block">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-mid">
                Category
              </span>
              <select
                value={serviceSlug}
                onChange={(e) => setServiceSlug(e.target.value)}
                className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">— none —</option>
                {ACTIVE_SERVICES.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.shortTitle}
                  </option>
                ))}
              </select>
            </label>

            <label className="mt-3 block">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-mid">
                Area
              </span>
              <select
                value={areaSlug}
                onChange={(e) => setAreaSlug(e.target.value)}
                className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">— none —</option>
                {ADMIN_AREA_CHOICES.map((a) => (
                  <option key={a.slug} value={a.slug}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="mt-3 block">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-mid">
                Location (optional)
              </span>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Red Rock, Southern Highlands"
                className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
              />
            </label>

            <div className="mt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-mid">
                  Description (shown on site)
                </span>
                <button
                  type="button"
                  onClick={() => void suggestDescription()}
                  disabled={suggestingDesc}
                  className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-semibold text-red border border-red/30 hover:bg-red/5 disabled:opacity-60"
                  title="Ask AI to draft a 2-3 sentence description from category + location + materials"
                >
                  {suggestingDesc ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Writing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3 w-3" />
                      AI suggest
                    </>
                  )}
                </button>
              </div>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                placeholder="2-3 sentence project description for the public page..."
                className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
              />
              {descSuggestions.length > 0 && (
                <div className="mt-2 space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-mid">
                    Alternate version:
                  </div>
                  {descSuggestions.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setDescription(s)}
                      className="block w-full rounded border border-gray-200 bg-cream px-2 py-1.5 text-left text-xs leading-5 text-charcoal hover:border-red hover:text-red"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm text-charcoal">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="rounded border-gray-300"
              />
              Published (visible on the live site)
            </label>
          </div>

          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-red px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save Changes
              </>
            )}
          </button>

          {/* Sprint 21.22: Sync-tags button. Fixes projects whose linked
              assets are still tagged with the wrong service (missing from
              /categories/<service> even though the project is tagged). */}
          <button
            type="button"
            onClick={() => void syncAssetTags()}
            disabled={syncingTags || saving || !serviceSlug}
            title={
              serviceSlug
                ? "Rewrite every linked photo's service + area + location to match this project. Fixes 'can't find my project on /categories' bugs."
                : "Pick a category first."
            }
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-navy/30 bg-navy/5 px-4 py-2.5 text-xs font-semibold text-navy transition hover:bg-navy/10 disabled:opacity-50"
          >
            {syncingTags ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Syncing photo tags...
              </>
            ) : (
              <>↻ Sync photo tags to this project</>
            )}
          </button>

          {message && (
            <div
              className={`rounded-lg p-3 text-sm ${
                message === "Saved."
                  ? "bg-green-50 text-green-800"
                  : "border border-red/30 bg-red/5 text-red"
              }`}
            >
              {message}
            </div>
          )}
        </div>
      </div>

      {showPicker && (
        <LibraryPicker
          excludeIds={assets.map((a) => a.id)}
          onClose={() => setShowPicker(false)}
          onAdd={addFromLibrary}
        />
      )}
    </>
  );
}

// ─── Library picker modal ──────────────────────────────────────────
function LibraryPicker({
  excludeIds,
  onClose,
  onAdd,
}: {
  excludeIds: string[];
  onClose: () => void;
  onAdd: (items: LibraryItem[]) => void;
}) {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const [service, setService] = useState("");
  const [includeDrafts, setIncludeDrafts] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(
    async (fresh: boolean) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("limit", "60");
        if (q.trim()) params.set("q", q.trim());
        if (service) params.set("service", service);
        if (includeDrafts) params.set("includeDrafts", "1");
        // Keep the exclude list capped (URL length)
        if (excludeIds.length > 0 && excludeIds.length <= 100) {
          params.set("exclude", excludeIds.join(","));
        }
        if (!fresh && cursor) params.set("cursor", cursor);
        const res = await fetch(`/api/admin/library?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok: boolean;
          items?: LibraryItem[];
          nextCursor?: string | null;
        };
        if (data.ok && data.items) {
          setItems((prev) => (fresh ? data.items! : [...prev, ...data.items!]));
          setCursor(data.nextCursor ?? null);
        }
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, service, includeDrafts, excludeIds.join(",")],
  );

  // Fresh search when q / service / drafts change (debounced)
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setCursor(null);
      void load(true);
    }, 220);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, service, includeDrafts]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function confirm() {
    const picked = items.filter((i) => selected.has(i.id));
    onAdd(picked);
  }

  const selectedList = useMemo(
    () => items.filter((i) => selected.has(i.id)),
    [items, selected],
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="mt-10 flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 p-4">
          <div>
            <h2 className="font-display text-xl text-charcoal">Add Photos from Library</h2>
            <p className="mt-0.5 text-xs text-gray-mid">
              Search your whole catalog. Multi-select, then Add.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-gray-mid hover:bg-cream hover:text-charcoal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 bg-cream p-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-mid" />
            <input
              type="text"
              placeholder="Search by title, keyword, alt text..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-full rounded border border-gray-300 bg-white pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <select
            value={service}
            onChange={(e) => setService(e.target.value)}
            className="rounded border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All categories</option>
            {ACTIVE_SERVICES.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.shortTitle}
              </option>
            ))}
          </select>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-gray-mid">
            <input
              type="checkbox"
              checked={includeDrafts}
              onChange={(e) => setIncludeDrafts(e.target.checked)}
              className="rounded"
            />
            Include drafts
          </label>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-3">
          {items.length === 0 && !loading ? (
            <div className="py-12 text-center text-sm text-gray-mid">
              No photos match. Try clearing filters or ticking &quot;Include drafts&quot;.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                {items.map((item) => {
                  const isSelected = selected.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggle(item.id)}
                      className={`group relative aspect-square overflow-hidden rounded-md border-2 transition ${
                        isSelected
                          ? "border-red shadow"
                          : "border-transparent hover:border-gray-300"
                      }`}
                      title={item.title ?? item.alt ?? ""}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={posterUrl(item)}
                        alt={item.alt ?? ""}
                        className="absolute inset-0 h-full w-full object-cover"
                        loading="lazy"
                      />
                      {item.kind === "VIDEO" && (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-black/60 backdrop-blur-sm">
                            <Play className="h-3 w-3 fill-white text-white" />
                          </div>
                        </div>
                      )}
                      {isSelected && (
                        <div className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red text-white">
                          <Check className="h-3 w-3" />
                        </div>
                      )}
                      {!item.published && (
                        <div className="absolute bottom-1 left-1 rounded bg-yellow-200 px-1 text-[8px] font-bold uppercase text-yellow-900">
                          DRAFT
                        </div>
                      )}
                      {item.linkedProjectTitle && (
                        <div
                          className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1 py-0.5 text-[8px] font-semibold text-white"
                          title={`Already in: ${item.linkedProjectTitle}`}
                        >
                          in: {item.linkedProjectTitle}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
              {cursor && (
                <div className="mt-4 text-center">
                  <button
                    type="button"
                    onClick={() => void load(false)}
                    disabled={loading}
                    className="rounded border border-gray-300 bg-white px-4 py-2 text-xs font-semibold hover:border-red hover:text-red disabled:opacity-60"
                  >
                    {loading ? "Loading..." : "Load more"}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-gray-200 bg-cream p-4">
          <div className="text-sm text-charcoal">
            {selected.size === 0
              ? "Tap photos to select"
              : `${selected.size} selected${selectedList.length < selected.size ? " (some off-page)" : ""}`}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-charcoal hover:border-gray-400"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={selected.size === 0}
              className="rounded-lg bg-red px-4 py-2 text-sm font-semibold text-white hover:bg-red-dark disabled:opacity-50"
            >
              Add {selected.size || ""} to project
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
