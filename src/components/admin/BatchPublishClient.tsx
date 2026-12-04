"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Loader2, Check, Star, Play } from "lucide-react";
import { ACTIVE_SERVICES } from "@/content/services";
import { videoPosterUrl } from "@/lib/cloudinaryPoster";
import { ADMIN_AREA_CHOICES } from "@/content/areas";
import ShareToSocialPanel, {
  emptyShareValue,
  type ShareToSocialValue,
} from "@/components/admin/ShareToSocialPanel";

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
  title?: string | null;
  serviceSlug?: string | null;
  areaSlug?: string | null;
} | null;

/**
 * Turn a Cloudinary video URL into its first-frame poster JPG so we can
 * show the video's poster in the hero + strip without loading the clip.
 */
function posterUrl(a: BatchAsset): string {
  if (a.kind !== "VIDEO") return a.secureUrl;
  return videoPosterUrl(a.secureUrl);
}

/**
 * BatchPublishClient — the "lay it all out and pick the hero" screen.
 *
 * NEW layout (Sprint 21.7):
 *   ┌───────────────────────────────┐
 *   │ BIG HERO showing current lead │
 *   │ (video or image, with chrome) │
 *   ├───────────────────────────────┤
 *   │ [AI pick] button + reason     │
 *   ├───────────────────────────────┤
 *   │ Horizontal thumbnail strip → →│
 *   ├───────────────────────────────┤
 *   │ Title / Category / Publish    │
 *   └───────────────────────────────┘
 *
 * Videos work as the lead. Strip includes every asset in upload order.
 */
export default function BatchPublishClient({ batchId }: { batchId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [assets, setAssets] = useState<BatchAsset[]>([]);
  const [leadId, setLeadId] = useState<string | null>(null);
  const [projectTitle, setProjectTitle] = useState("");
  const [serviceSlug, setServiceSlug] = useState<string>("");
  const [areaSlug, setAreaSlug] = useState<string>("");
  const [internalTitle, setInternalTitle] = useState("");
  const [internalClient, setInternalClient] = useState("");
  const [internalAddress, setInternalAddress] = useState("");
  const [setCategoryHero, setSetCategoryHero] = useState(false);
  const [publishLive, setPublishLive] = useState(true);
  // Sprint 21.36 — Share to Social panel state
  const [social, setSocial] = useState<ShareToSocialValue>(emptyShareValue());
  const [socialStatus, setSocialStatus] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState<Suggestion>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stripRef = useRef<HTMLDivElement | null>(null);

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
        setLeadId(data.assets[0]?.id ?? null);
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

  const leadAsset = useMemo(
    () => assets.find((a) => a.id === leadId) ?? assets[0] ?? null,
    [assets, leadId],
  );

  // Keep the strip scrolled so the current lead thumb is in view
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || !leadId) return;
    const el = strip.querySelector<HTMLButtonElement>(`[data-id="${leadId}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [leadId]);

  const askAi = useCallback(async () => {
    setSuggesting(true);
    setSuggestion(null);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/upload-batches/${batchId}/suggest-cover`,
        { method: "POST" },
      );
      const json = (await res.json()) as {
        ok: boolean;
        suggestion?: Suggestion;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error || `HTTP ${res.status}`);
      } else if (json.suggestion) {
        setSuggestion(json.suggestion);
        setLeadId(json.suggestion.assetId);
        // Sprint 21.21: also auto-fill the project title + service + area
        // so one click populates the whole form. Only overwrite empty
        // fields so we don't stomp on what Brandon already typed.
        if (json.suggestion.title && !projectTitle.trim()) {
          setProjectTitle(json.suggestion.title);
        }
        if (json.suggestion.serviceSlug && !serviceSlug) {
          setServiceSlug(json.suggestion.serviceSlug);
        }
        if (json.suggestion.areaSlug && !areaSlug) {
          setAreaSlug(json.suggestion.areaSlug);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI suggestion failed");
    } finally {
      setSuggesting(false);
    }
  }, [batchId, projectTitle, serviceSlug, areaSlug]);

  const publish = useCallback(async () => {
    if (!projectTitle.trim()) {
      setError("Project title is required.");
      return;
    }
    if (!leadId) {
      setError("Pick a lead first.");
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
            coverAssetId: leadId,
            serviceSlug: serviceSlug || null,
            areaSlug: areaSlug || null,
            internalTitle: internalTitle.trim() || null,
            internalClient: internalClient.trim() || null,
            internalAddress: internalAddress.trim() || null,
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
        return;
      }
      if (!json.project) {
        setPublishing(false);
        return;
      }

      // Sprint 21.36 — if any social platform is on, fire the post-now
      // orchestrator before redirecting. Published assets must exist
      // before we can post (Cloudinary URLs come from the asset rows).
      const anySocial =
        publishLive &&
        (social.enabled.instagram ||
          social.enabled.facebook ||
          social.enabled.pinterest);

      if (anySocial) {
        setSocialStatus("Posting to social — hang tight.");
        try {
          const chosen: {
            instagram?: { caption: string; hashtags: string };
            facebook?: { caption: string; hashtags: string };
            pinterest?: { caption: string; hashtags: string; boardName?: string };
          } = {};
          if (social.enabled.instagram)
            chosen.instagram = social.captions.instagram;
          if (social.enabled.facebook)
            chosen.facebook = social.captions.facebook;
          if (social.enabled.pinterest)
            chosen.pinterest = {
              ...social.captions.pinterest,
              boardName: social.pinterestBoard ?? undefined,
            };

          const siteUrl =
            process.env.NEXT_PUBLIC_SITE_URL ||
            (typeof window !== "undefined" ? window.location.origin : "");
          const postRes = await fetch("/api/admin/social/post-now", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              projectTitle: projectTitle.trim(),
              projectUrl: `${siteUrl}/projects/${json.project.slug}`,
              leadAssetId: social.leadAssetId ?? leadId,
              extraAssetIds: social.extraAssetIds,
              platforms: chosen,
            }),
          });
          const postJson = (await postRes.json()) as {
            ok?: boolean;
            outcomes?: Array<{ platform: string; ok: boolean; error: string | null }>;
            error?: string;
          };
          if (!postRes.ok || !postJson.ok) {
            const failed =
              postJson.outcomes
                ?.filter((o) => !o.ok)
                .map((o) => `${o.platform}: ${o.error ?? "failed"}`)
                .join("; ") ?? postJson.error ?? "unknown";
            setSocialStatus(
              `Some posts failed — Tyler was notified. ${failed}. Check the Social Queue.`,
            );
          } else {
            setSocialStatus("Posted to social.");
          }
        } catch (err) {
          setSocialStatus(
            `Social post error — Tyler was notified. ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      router.push(`/projects/${json.project.slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publish failed");
      setPublishing(false);
    }
  }, [batchId, projectTitle, leadId, serviceSlug, areaSlug, internalTitle, internalClient, internalAddress, setCategoryHero, publishLive, router, social]);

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

  const leadIndex = leadAsset ? assets.findIndex((a) => a.id === leadAsset.id) : -1;
  const videoCount = assets.filter((a) => a.kind === "VIDEO").length;
  const imageCount = assets.length - videoCount;

  return (
    <>
      {/* Header */}
      <div className="mt-8">
        <Link href="/admin/photos" className="text-sm text-gray-mid hover:text-red">
          ← Back to Photos
        </Link>
        <h1 className="mt-2 text-3xl text-charcoal md:text-4xl">Publish Batch as Project</h1>
        <p className="mt-2 text-gray-mid">
          {imageCount} photo{imageCount === 1 ? "" : "s"}
          {videoCount > 0 ? ` + ${videoCount} video${videoCount === 1 ? "" : "s"}` : ""} in this batch.
          Pick the lead (photo OR video), name the project, publish.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* LEFT: hero + AI + strip */}
        <div className="lg:col-span-3">
          {/* HERO — big preview of current lead. Natural aspect ratio so
              portrait photos don't get letterboxed into a landscape box. */}
          <div
            className="relative mx-auto overflow-hidden rounded-2xl bg-charcoal shadow-lg"
            style={{
              aspectRatio:
                leadAsset?.width && leadAsset?.height
                  ? `${leadAsset.width} / ${leadAsset.height}`
                  : "4 / 3",
              maxHeight: "75vh",
              maxWidth: "100%",
            }}
          >
            {leadAsset ? (
              leadAsset.kind === "VIDEO" ? (
                <video
                  key={leadAsset.id}
                  src={leadAsset.secureUrl}
                  poster={posterUrl(leadAsset)}
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="metadata"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={leadAsset.id}
                  src={leadAsset.secureUrl}
                  alt={leadAsset.alt ?? leadAsset.title ?? ""}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )
            ) : null}

            {/* LEAD badge top-left */}
            <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-red px-3 py-1 text-xs font-bold text-white shadow-md">
              <Star className="h-3.5 w-3.5 fill-white" />
              LEAD · #{leadIndex + 1} of {assets.length}
            </div>

            {leadAsset?.kind === "VIDEO" && (
              <div className="absolute right-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                VIDEO
              </div>
            )}

            {suggestion?.assetId === leadAsset?.id && (
              <div className="absolute bottom-3 left-3 right-3 rounded-lg bg-black/70 px-3 py-2 text-xs text-white backdrop-blur-sm">
                <div className="flex items-start gap-1.5">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-red" />
                  <div>
                    <div className="font-semibold">AI picked this one.</div>
                    <div className="mt-0.5 text-white/85">{suggestion?.reason}</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* AI pick button */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void askAi()}
              disabled={suggesting}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-charcoal shadow-sm transition hover:border-red hover:text-red disabled:opacity-60"
              style={{ border: "1px solid var(--color-gray-200, #e5e7eb)" }}
            >
              {suggesting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  AI is working...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-red" />
                  {suggestion
                    ? "Run AI again"
                    : "✨ Let AI fill everything (lead + title + category + area)"}
                </>
              )}
            </button>
            {suggestion && leadId !== suggestion.assetId && (
              <button
                type="button"
                onClick={() => setLeadId(suggestion.assetId)}
                className="rounded-lg border border-red/30 bg-red/5 px-3 py-2 text-xs font-semibold text-red hover:bg-red/10"
              >
                ← Use AI&apos;s pick
              </button>
            )}
            <span className="text-xs text-gray-mid">
              — or scroll the strip below and tap any to make it the lead
            </span>
          </div>

          {/* STRIP — horizontal scroll through every asset */}
          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-gray-mid">
                All {assets.length} shots — tap to make it the LEAD
              </h2>
              <span className="text-xs text-gray-mid">
                #{leadIndex + 1} currently selected
              </span>
            </div>
            <div
              ref={stripRef}
              className="scrollbar-none flex gap-2 overflow-x-auto pb-2"
              style={{ scrollbarWidth: "none" }}
            >
              {assets.map((asset, i) => {
                const isLead = asset.id === leadId;
                const wasAiPick = suggestion?.assetId === asset.id;
                const aspectRatio =
                  asset.width && asset.height
                    ? `${asset.width} / ${asset.height}`
                    : "4 / 3";
                return (
                  <button
                    key={asset.id}
                    type="button"
                    data-id={asset.id}
                    onClick={() => setLeadId(asset.id)}
                    className={`relative flex-shrink-0 overflow-hidden rounded-lg transition ${
                      isLead
                        ? "ring-4 ring-red shadow-lg"
                        : "opacity-70 ring-2 ring-transparent hover:opacity-100 hover:ring-gray-300"
                    }`}
                    style={{ aspectRatio, height: 112 }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={posterUrl(asset)}
                      alt={asset.alt ?? ""}
                      className="absolute inset-0 h-full w-full object-cover"
                      loading="lazy"
                    />
                    <div className="absolute left-1 top-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                      {i + 1}
                    </div>
                    {asset.kind === "VIDEO" && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 backdrop-blur-sm">
                          <Play className="h-3.5 w-3.5 fill-white text-white" />
                        </div>
                      </div>
                    )}
                    {isLead && (
                      <div className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-red text-[11px] font-bold text-white shadow">
                        <Star className="h-3.5 w-3.5 fill-white" />
                      </div>
                    )}
                    {wasAiPick && !isLead && (
                      <div className="absolute right-1 top-1 rounded-full bg-black/70 p-1 backdrop-blur-sm">
                        <Sparkles className="h-3 w-3 text-red" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT: form */}
        <div className="space-y-4 lg:col-span-2">
          {/* Sprint 21.9 — Admin-only private label */}
          <details className="rounded-xl border-2 border-navy/40 bg-navy/5 p-4">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-charcoal">
              <span className="inline-flex items-center gap-1 rounded bg-navy px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                🔒 Admin Only
              </span>
              Private Label (client name, address, nickname)
            </summary>
            <p className="mt-2 text-xs text-gray-mid">
              Searchable in admin only. Never shown publicly.
            </p>
            <label className="mt-3 block">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-mid">
                Nickname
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
                Client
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
                Address
              </span>
              <input
                value={internalAddress}
                onChange={(e) => setInternalAddress(e.target.value)}
                placeholder="2415 Pine Shadow Dr, Henderson"
                className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
              />
            </label>
          </details>

          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h2 className="font-display text-lg text-charcoal">Public Project Details</h2>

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

          {/* Sprint 21.36 — Share to Social panel (opt-in) */}
          {publishLive ? (
            <ShareToSocialPanel
              assets={assets.map((a) => ({
                id: a.id,
                secureUrl: a.secureUrl,
                kind: a.kind,
                alt: a.alt,
              }))}
              projectTitle={projectTitle}
              serviceSlug={serviceSlug || null}
              areaSlug={areaSlug || null}
              value={social}
              onChange={setSocial}
            />
          ) : null}

          <button
            type="button"
            onClick={() => void publish()}
            disabled={publishing || !leadId || !projectTitle.trim()}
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
                {publishLive
                  ? social.enabled.instagram ||
                    social.enabled.facebook ||
                    social.enabled.pinterest
                    ? "Publish Project + Post to Social"
                    : "Publish Project"
                  : "Save as Draft Project"}
              </>
            )}
          </button>

          {socialStatus ? (
            <div className="rounded-lg border border-navy/20 bg-navy/5 p-3 text-sm text-navy">
              {socialStatus}
            </div>
          ) : null}

          {error && (
            <div className="rounded-lg border border-red/30 bg-red/5 p-3 text-sm text-red">
              {error}
            </div>
          )}

          {/* Tiny mobile help */}
          <p className="text-xs text-gray-mid">
            Tip: on mobile, swipe the thumbnail row left/right. Videos can be the lead — the first frame becomes the cover image.
          </p>
        </div>
      </div>
    </>
  );
}
