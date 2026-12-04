"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Facebook,
  Instagram,
  Sparkles,
  Send,
  Star,
  X,
  Youtube,
  Loader2,
} from "lucide-react";
import { videoPosterUrl } from "@/lib/cloudinaryPoster";

/**
 * Real "Share to Social" panel that lives at the bottom of Batch
 * Publish. Replaces the mockup once Brandon approves the design.
 *
 * Behaviour decisions baked in:
 *   - Platforms default OFF (opt-in).
 *   - Lead photo defaults to the project cover (the first asset in
 *     the batch). Horizontal thumbnail strip to swap.
 *   - Pinterest board auto-picks from the project's service, with two
 *     one-tap alternates below.
 *   - Per-platform captions, independent tone, AI-fillable per platform.
 *   - On publish, posts fire with 3-attempt retry; failures notify
 *     Tyler via email and leave a row in the Social Queue for manual
 *     retry.
 *
 * Sprint 21.36 — Phase 2.
 */

type Asset = {
  id: string;
  secureUrl: string;
  kind?: "IMAGE" | "VIDEO";
  alt?: string | null;
};

type PlatformStatus = {
  platform: string;
  label: string;
  connected: boolean;
  setupUrl: string;
};

type PlatformKey = "instagram" | "facebook" | "pinterest";

export type ShareToSocialValue = {
  enabled: Record<PlatformKey, boolean>;
  leadAssetId: string | null;
  extraAssetIds: string[];
  captions: Record<PlatformKey, { caption: string; hashtags: string }>;
  pinterestBoard: string | null;
};

export function emptyShareValue(): ShareToSocialValue {
  return {
    enabled: { instagram: false, facebook: false, pinterest: false },
    leadAssetId: null,
    extraAssetIds: [],
    captions: {
      instagram: { caption: "", hashtags: "" },
      facebook: { caption: "", hashtags: "" },
      pinterest: { caption: "", hashtags: "" },
    },
    pinterestBoard: null,
  };
}

export default function ShareToSocialPanel({
  assets,
  projectTitle,
  serviceSlug,
  areaSlug,
  value,
  onChange,
}: {
  assets: Asset[];
  projectTitle: string;
  serviceSlug: string | null;
  areaSlug: string | null;
  value: ShareToSocialValue;
  onChange: (next: ShareToSocialValue) => void;
}) {
  const [statusByPlatform, setStatusByPlatform] = useState<
    Record<string, PlatformStatus>
  >({});
  const [boards, setBoards] = useState<string[]>([]);
  const [generating, setGenerating] = useState<PlatformKey | null>(null);

  // Load connection status once.
  useEffect(() => {
    let dead = false;
    async function load() {
      try {
        const res = await fetch("/api/admin/social/status");
        const data = (await res.json()) as { platforms?: PlatformStatus[] };
        if (!dead && data.platforms) {
          const byP: Record<string, PlatformStatus> = {};
          for (const p of data.platforms) byP[p.platform] = p;
          setStatusByPlatform(byP);
        }
      } catch {
        /* ignore */
      }
    }
    void load();
    return () => {
      dead = true;
    };
  }, []);

  // Load Pinterest boards once Pinterest is turned on.
  useEffect(() => {
    if (!value.enabled.pinterest) return;
    if (boards.length > 0) return;
    let dead = false;
    async function load() {
      try {
        const res = await fetch("/api/admin/social/pinterest/boards");
        const data = (await res.json()) as {
          boards?: Array<{ name: string; serviceType?: string | null }>;
        };
        if (!dead && data.boards) {
          const names = data.boards.map((b) => b.name);
          setBoards(names);
          // Auto-pick the one tagged to this service, if any.
          if (!value.pinterestBoard) {
            const match =
              data.boards.find(
                (b) => b.serviceType && b.serviceType === serviceSlug,
              )?.name ?? names[0];
            if (match) {
              onChange({ ...value, pinterestBoard: match });
            }
          }
        }
      } catch {
        /* ignore */
      }
    }
    void load();
    return () => {
      dead = true;
    };
  }, [value, onChange, boards.length, serviceSlug]);

  // Default the lead to the first asset when assets arrive.
  useEffect(() => {
    if (!value.leadAssetId && assets.length > 0) {
      onChange({ ...value, leadAssetId: assets[0].id });
    }
  }, [assets, value, onChange]);

  const anyEnabled = Object.values(value.enabled).some(Boolean);
  const leadAsset =
    assets.find((a) => a.id === value.leadAssetId) ?? assets[0] ?? null;

  function toPreview(a: Asset) {
    return a.kind === "VIDEO" ? videoPosterUrl(a.secureUrl) : a.secureUrl;
  }

  function setPlatform(p: PlatformKey, on: boolean) {
    onChange({
      ...value,
      enabled: { ...value.enabled, [p]: on },
    });
  }

  function setLead(id: string) {
    onChange({
      ...value,
      leadAssetId: id,
      // The lead can't also be an extra.
      extraAssetIds: value.extraAssetIds.filter((x) => x !== id),
    });
  }

  function toggleExtra(id: string) {
    const has = value.extraAssetIds.includes(id);
    const next = has
      ? value.extraAssetIds.filter((x) => x !== id)
      : [...value.extraAssetIds, id].slice(0, 9);
    onChange({ ...value, extraAssetIds: next });
  }

  function setCaption(p: PlatformKey, field: "caption" | "hashtags", v: string) {
    onChange({
      ...value,
      captions: {
        ...value.captions,
        [p]: { ...value.captions[p], [field]: v },
      },
    });
  }

  const generate = useCallback(
    async (p: PlatformKey) => {
      setGenerating(p);
      try {
        const res = await fetch("/api/admin/social/generate-caption", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            platform: p,
            projectTitle,
            serviceSlug,
            areaSlug,
          }),
        });
        const data = (await res.json()) as {
          caption?: string;
          hashtags?: string;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        onChange({
          ...value,
          captions: {
            ...value.captions,
            [p]: {
              caption: data.caption ?? value.captions[p].caption,
              hashtags: data.hashtags ?? value.captions[p].hashtags,
            },
          },
        });
      } catch (err) {
        alert(
          `AI generation failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      } finally {
        setGenerating(null);
      }
    },
    [areaSlug, onChange, projectTitle, serviceSlug, value],
  );

  const PLATFORM_META: Record<
    PlatformKey,
    { label: string; icon: React.ElementType }
  > = {
    instagram: { label: "Instagram", icon: Instagram },
    facebook: { label: "Facebook", icon: Facebook },
    pinterest: {
      label: "Pinterest",
      icon: () => <span className="font-bold">P</span>,
    },
  };

  const boardAlternates = boards.filter((b) => b !== value.pinterestBoard).slice(0, 2);

  return (
    <section className="mt-8 overflow-hidden rounded-xl border-2 border-dashed border-navy bg-white shadow-sm">
      <header className="flex items-center gap-3 border-b border-gray-100 bg-gray-50 px-5 py-3">
        <Send className="h-4 w-4 text-navy" />
        <h2 className="font-ui text-sm font-semibold uppercase tracking-widest text-charcoal">
          Share to Social
        </h2>
        {!anyEnabled ? (
          <span className="font-ui ml-auto rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-charcoal">
            Opt-in — nothing selected
          </span>
        ) : (
          <span className="font-ui ml-auto rounded-full bg-red/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-red">
            Will post on publish
          </span>
        )}
      </header>

      <div className="space-y-6 p-5 md:p-6">
        {/* Platform picker */}
        <div>
          <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
            Where to Post
          </label>
          <p className="mt-1 font-ui text-[11px] text-gray-mid">
            Nothing posts unless you turn something on here.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(["instagram", "facebook", "pinterest"] as PlatformKey[]).map((p) => {
              const meta = PLATFORM_META[p];
              const status = statusByPlatform[p];
              const connected = status?.connected ?? false;
              const Icon = meta.icon;
              const checked = value.enabled[p];
              return (
                <button
                  key={p}
                  type="button"
                  onClick={connected ? () => setPlatform(p, !checked) : undefined}
                  disabled={!connected}
                  className={`flex items-center gap-3 rounded-sm border-2 px-3 py-2.5 text-left transition-all ${
                    !connected
                      ? "cursor-not-allowed border-gray-200 bg-gray-50 opacity-60"
                      : checked
                        ? "border-red bg-red/5"
                        : "border-gray-300 bg-white hover:border-red"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full ${
                      !connected
                        ? "bg-gray-200 text-gray-400"
                        : checked
                          ? "bg-red text-white"
                          : "bg-gray-100 text-charcoal"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="flex-1">
                    <p className="font-ui text-sm font-semibold text-charcoal">
                      {meta.label}
                    </p>
                    <p className="font-ui text-[11px] text-gray-mid">
                      {connected
                        ? checked
                          ? "Will post"
                          : "Tap to include"
                        : "Not connected — set up in Settings"}
                    </p>
                  </div>
                  {checked && connected ? <Check className="h-5 w-5 text-red" /> : null}
                </button>
              );
            })}
            {/* YouTube — placeholder */}
            <div className="flex cursor-not-allowed items-center gap-3 rounded-sm border-2 border-gray-200 bg-gray-50 px-3 py-2.5 opacity-60">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-200 text-gray-400">
                <Youtube className="h-4 w-4" />
              </span>
              <div className="flex-1">
                <p className="font-ui text-sm font-semibold text-charcoal">
                  YouTube Shorts
                </p>
                <p className="font-ui text-[11px] text-gray-mid">
                  Upload path not yet built
                </p>
              </div>
            </div>
          </div>
        </div>

        {anyEnabled ? (
          <>
            {/* Lead photo */}
            {assets.length > 0 && leadAsset ? (
              <div>
                <div className="flex items-center justify-between">
                  <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
                    Lead Photo
                  </label>
                  <p className="font-ui text-[11px] text-gray-mid">
                    Tap any thumbnail below to swap
                  </p>
                </div>
                <div className="mt-3 overflow-hidden rounded-sm border border-gray-200 shadow-sm">
                  <div className="relative aspect-[4/3] w-full bg-charcoal">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={toPreview(leadAsset)}
                      alt={leadAsset.alt ?? ""}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <span className="font-ui absolute left-3 top-3 flex items-center gap-1 rounded-full bg-red px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white">
                      <Star className="h-3 w-3 fill-white" /> Lead
                    </span>
                    {leadAsset.id === assets[0].id ? (
                      <span className="font-ui absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-white">
                        Project cover (default)
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3">
                  <div
                    className="flex gap-2 overflow-x-auto pb-2"
                    style={{ scrollSnapType: "x mandatory" }}
                  >
                    {assets.map((a) => {
                      const isLead = a.id === value.leadAssetId;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setLead(a.id)}
                          style={{ scrollSnapAlign: "start" }}
                          className={`relative flex-shrink-0 overflow-hidden rounded-sm border-2 transition-all ${
                            isLead
                              ? "border-red ring-2 ring-red/30"
                              : "border-gray-200 hover:border-red"
                          }`}
                          aria-label="Use as lead photo"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={toPreview(a)}
                            alt=""
                            className="h-20 w-28 object-cover sm:h-24 sm:w-32"
                            loading="lazy"
                          />
                          {isLead ? (
                            <span className="font-ui absolute inset-x-0 bottom-0 bg-red/90 py-0.5 text-center text-[9px] font-bold uppercase tracking-widest text-white">
                              Lead
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}

            {/* Carousel extras for IG/FB */}
            {(value.enabled.instagram || value.enabled.facebook) &&
            assets.length > 1 ? (
              <div>
                <div className="flex items-center justify-between">
                  <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
                    Extra Photos for Carousel
                  </label>
                  <p className="font-ui text-[11px] text-gray-mid">
                    After the lead. Up to 9 (IG limit).
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {assets
                    .filter((a) => a.id !== value.leadAssetId)
                    .map((a) => {
                      const on = value.extraAssetIds.includes(a.id);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => toggleExtra(a.id)}
                          className={`relative h-16 w-20 overflow-hidden rounded-sm border-2 ${
                            on ? "border-red" : "border-gray-200"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={toPreview(a)}
                            alt=""
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                          {on ? (
                            <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red text-white">
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                </div>
                <p className="mt-2 font-ui text-[11px] text-gray-mid">
                  {value.extraAssetIds.length} of 9 selected
                </p>
              </div>
            ) : null}

            {/* Per-platform caption blocks */}
            {(["instagram", "facebook", "pinterest"] as PlatformKey[])
              .filter((p) => value.enabled[p])
              .map((p) => (
                <div
                  key={p}
                  className="rounded-sm border border-gray-200 bg-gray-50/50 p-4"
                >
                  <div className="flex items-center justify-between">
                    <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
                      {PLATFORM_META[p].label} caption
                    </label>
                    <button
                      type="button"
                      disabled={generating === p}
                      onClick={() => void generate(p)}
                      className="font-ui inline-flex items-center gap-1 rounded-sm bg-navy px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                    >
                      {generating === p ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin" /> Writing…
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3 w-3" /> AI Write ({p})
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={value.captions[p].caption}
                    onChange={(e) => setCaption(p, "caption", e.target.value)}
                    placeholder={
                      p === "instagram"
                        ? "Short + punchy — AI will tune this to Instagram's vibe"
                        : p === "facebook"
                          ? "Conversational, more context — AI will tune to Facebook"
                          : "SEO-friendly pin description — AI will tune for Pinterest"
                    }
                    className="mt-2 w-full rounded-sm border border-gray-300 bg-white px-3 py-2.5 text-sm text-charcoal focus:border-red focus:outline-none"
                  />
                  <input
                    type="text"
                    value={value.captions[p].hashtags}
                    onChange={(e) => setCaption(p, "hashtags", e.target.value)}
                    placeholder="Hashtags"
                    className="mt-2 w-full rounded-sm border border-gray-300 bg-white px-3 py-2 text-sm text-charcoal focus:border-red focus:outline-none"
                  />
                </div>
              ))}

            {/* Pinterest board */}
            {value.enabled.pinterest ? (
              <div className="rounded-sm border border-amber-200 bg-amber-50 p-4">
                <p className="font-ui text-xs uppercase tracking-widest text-amber-900">
                  Pinterest Board
                </p>
                {value.pinterestBoard ? (
                  <button
                    type="button"
                    className="mt-2 flex w-full items-center justify-between rounded-sm border-2 border-amber-600 bg-white px-3 py-2.5 text-left"
                  >
                    <div>
                      <p className="font-ui text-sm font-semibold text-charcoal">
                        {value.pinterestBoard}
                      </p>
                      <p className="font-ui text-[11px] text-amber-900">
                        Auto-picked from the project&apos;s service
                      </p>
                    </div>
                    <Check className="h-5 w-5 text-amber-700" />
                  </button>
                ) : (
                  <p className="mt-2 text-xs text-amber-900">
                    No boards found yet. Sync them in{" "}
                    <a href="/admin/social/pinterest" className="underline">
                      Pinterest settings
                    </a>
                    .
                  </p>
                )}

                {boardAlternates.length > 0 ? (
                  <>
                    <p className="mt-3 font-ui text-[11px] uppercase tracking-widest text-amber-900">
                      Or pick instead
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {boardAlternates.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() =>
                            onChange({ ...value, pinterestBoard: b })
                          }
                          className="font-ui rounded-full border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-charcoal hover:border-amber-600"
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}

                <p className="mt-3 font-ui text-[11px] text-amber-900">
                  The pin links back to the project page. Alt text uses the
                  project title.
                </p>
              </div>
            ) : null}

            {/* Clear / reset */}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => onChange(emptyShareValue())}
                className="font-ui inline-flex items-center gap-1 rounded-sm text-xs text-gray-mid hover:text-red"
              >
                <X className="h-3.5 w-3.5" /> Clear social
              </button>
            </div>
          </>
        ) : (
          <p className="rounded-sm border border-gray-200 bg-gray-50 p-4 text-center text-sm text-gray-mid">
            Flip on a platform above to set up the post.
          </p>
        )}
      </div>
    </section>
  );
}
