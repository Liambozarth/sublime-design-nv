"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Loader2, Check, Star } from "lucide-react";
import { ACTIVE_SERVICES } from "@/content/services";
import { ADMIN_AREA_CHOICES } from "@/content/areas";

type BatchAsset = {
  id: string;
  secureUrl: string;
  publicId: string;
  kind: "IMAGE" | "VIDEO";
  title: string | null;
  alt: string | null;
  width: number | null;
  height: number | null;
  published: boolean;
  reviewStatus: string;
  primaryServiceSlug: string | null;
  areaSlug: string | null;
  location: string | null;
  createdAt: string;
  isAnyProjectCover: boolean;
};

type Suggestion = {
  assetId: string;
  reason: string;
} | null;

/**
 * BatchPublishClient — the "lay it all out and pick the hero" screen.
 *
 * Shows every photo in the batch as a thumbnail grid. Admin picks one
 * (either manually or with the AI suggestion button), fills in the
 * project title + service + area, and hits Publish — one API call
 * creates the Project, links every photo, sets the cover, and
 * publishes everything.
 *
 * Sprint 21.6.
 */
export default function BatchPublishClient({ batchId }: { batchId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [assets, setAssets] = useState<BatchAsset[]>([]);
  const [coverAssetId, setCoverAssetId] = useState<string | null>(null);
  const [projectTitle, setProjectTitle] = useState("");
  const [serviceSlug, setServiceSlug] = useState<string>("");
  const [areaSlug, setAreaSlug] = useState<string>("");
  const [setCategoryHero, setSetCategoryHero] = useState(false);
  const [publishLive, setPublishLive] = useState(true);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState<Suggestion>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load batch
  useEffect(() => {
    void fetch(`/api/admin/upload-batches/${batchId}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data: { ok: boolean; assets?: BatchAsset[]; inferredDefaults?: { primaryServiceSlug: string | null; areaSlug: string | null } }) => {
        if (!data.ok || !data.assets) {
          setError("Batch not found or empty.");
          setLoading(false);
          return;
        }
        setAssets(data.assets);
        // Preselect the first asset as cover
        setCoverAssetId(data.assets[0]?.id ?? null);
        // Preselect service + area from the first asset if set
        if (data.inferredDefaults?.primaryServiceSlug) {
          setServiceSlug(data.inferredDefaults.primaryServiceSlug);
        }
        if (data.inferredDefaults?.areaSlug) {
          setAreaSlug(data.inferredDefaults.areaSlug);
        }
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load batch");
        setLoading(false);
      });
  }, [batchId]);

  const askAi = useCallback(async () => {
    setSuggesting(true);
    setSuggestion(null);
    try {
      const res = await fetch(
        `/api/admin/upload-batches/${batchId}/suggest-cover`,
        { method: "POST" },
      );
      const json = (await res.json()) as {
        ok: boolean;
        suggestion?: { assetId: string; reason: string } | null;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error || `HTTP ${res.status}`);
      } else if (json.suggestion) {
        setSuggestion(json.suggestion);
        setCoverAssetId(json.suggestion.assetId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI suggestion failed");
    } finally {
      setSuggesting(false);
    }
  }, [batchId]);

  const publish = useCallback(async () => {
    if (!projectTitle.trim()) {
      setError("Project title is required.");
      return;
    }
    if (!coverAssetId) {
      setError("Pick a cover photo first.");
      return;
    }
    setPublishing(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/upload-batches/${batchId}/publish`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectTitle: projectTitle.trim(),
            coverAssetId,
            serviceSlug: serviceSlug || null,
            areaSlug: areaSlug || null,
            setCategoryHero,
            publish: publishLive,
          }),
        },
      );
      const json = (await res.json()) as {
        ok: boolean;
        project?: { slug: string };
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error || `HTTP ${res.status}`);
        setPublishing(false);
      } else if (json.project) {
        // Navigate to the live project page
        router.push(`/projects/${json.project.slug}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publish failed");
      setPublishing(false);
    }
  }, [batchId, projectTitle, coverAssetId, serviceSlug, areaSlug, setCategoryHero, publishLive, router]);

  if (loading) {
    return (
      <div className="mt-20 flex items-center justify-center text-gray-mid">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading batch...
      </div>
    );
  }

  if (error && assets.length === 0) {
    return (
      <div className="mt-10 rounded-xl border border-red/20 bg-red/5 p-8">
        <p className="text-red">{error}</p>
        <Link href="/admin/photos" className="mt-4 inline-block text-sm text-red underline">
          ← Back to Photos
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="mt-8">
        <Link href="/admin/photos" className="text-sm text-gray-mid hover:text-red">
          ← Back to Photos
        </Link>
        <h1 className="mt-2 text-3xl text-charcoal md:text-4xl">Publish Batch as Project</h1>
        <p className="mt-2 text-gray-mid">
          {assets.length} photos in this batch. Pick the lead photo, fill in the project
          details, and publish them all at once.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Thumbnail grid — 2 cols */}
        <div className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl text-charcoal">
              Pick the lead / cover photo
            </h2>
            <button
              type="button"
              onClick={() => void askAi()}
              disabled={suggesting}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-charcoal transition hover:border-red hover:text-red disabled:opacity-60"
            >
              {suggesting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  AI is looking...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-red" />
                  Let AI pick the best photo
                </>
              )}
            </button>
          </div>

          {suggestion && (
            <div className="mb-4 rounded-lg border border-red/30 bg-red/5 p-3 text-sm">
              <div className="flex items-start gap-2">
                <Sparkles className="mt-0.5 h-4 w-4 flex-shrink-0 text-red" />
                <div>
                  <div className="font-semibold text-charcoal">
                    AI picked the highlighted photo below.
                  </div>
                  <div className="mt-0.5 text-gray-mid">{suggestion.reason}</div>
                  <div className="mt-1 text-xs text-gray-mid">
                    You can still tap any other photo to override.
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {assets.map((asset) => {
              const isCover = coverAssetId === asset.id;
              const wasAiPick = suggestion?.assetId === asset.id;
              const aspectRatio =
                asset.width && asset.height
                  ? `${asset.width} / ${asset.height}`
                  : "1 / 1";
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => setCoverAssetId(asset.id)}
                  className={`group relative overflow-hidden rounded-lg border-4 outline-none transition ${
                    isCover
                      ? "border-red shadow-lg"
                      : "border-transparent hover:border-gray-300"
                  }`}
                  style={{ aspectRatio }}
                >
                  {asset.kind === "VIDEO" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={asset.secureUrl
                        .replace("/video/upload/", "/image/upload/f_auto,q_auto/")
                        .replace(/\.(mp4|mov|webm|m4v)$/i, ".jpg")}
                      alt={asset.alt ?? ""}
                      className="absolute inset-0 h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={asset.secureUrl}
                      alt={asset.alt ?? ""}
                      className="absolute inset-0 h-full w-full object-cover"
                      loading="lazy"
                    />
                  )}
                  {isCover && (
                    <div className="absolute left-1 top-1 inline-flex items-center gap-1 rounded-full bg-red px-2 py-0.5 text-[10px] font-semibold text-white">
                      <Star className="h-3 w-3" />
                      LEAD
                    </div>
                  )}
                  {wasAiPick && !isCover && (
                    <div className="absolute left-1 top-1 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                      <Sparkles className="h-3 w-3" />
                      AI PICK
                    </div>
                  )}
                  {asset.kind === "VIDEO" && (
                    <div className="absolute right-1 top-1 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      VIDEO
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Form sidebar */}
        <div className="space-y-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h2 className="font-display text-lg text-charcoal">Project Details</h2>

            <label className="mt-4 block">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-mid">
                Project Title <span className="text-red">*</span>
              </span>
              <input
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                placeholder="e.g., White Oak Kitchen in Henderson"
                className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="mt-3 block">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-mid">
                Service / Category
              </span>
              <select
                value={serviceSlug}
                onChange={(e) => setServiceSlug(e.target.value)}
                className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">— pick a category —</option>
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

            <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm text-charcoal">
              <input
                type="checkbox"
                checked={setCategoryHero}
                onChange={(e) => setSetCategoryHero(e.target.checked)}
                className="rounded border-gray-300"
                disabled={!serviceSlug}
              />
              Also make this the hero on /categories/{serviceSlug || "<pick service>"}
            </label>

            <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-charcoal">
              <input
                type="checkbox"
                checked={publishLive}
                onChange={(e) => setPublishLive(e.target.checked)}
                className="rounded border-gray-300"
              />
              Publish everything to the live site now
            </label>
          </div>

          <button
            type="button"
            onClick={() => void publish()}
            disabled={publishing || !coverAssetId || !projectTitle.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-red px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {publishing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Publishing...
              </>
            ) : (
              <>
                <Check className="h-4 w-4" />
                {publishLive ? "Publish Project" : "Save as Draft Project"}
              </>
            )}
          </button>

          {error && (
            <div className="rounded-lg border border-red/30 bg-red/5 p-3 text-sm text-red">
              {error}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
