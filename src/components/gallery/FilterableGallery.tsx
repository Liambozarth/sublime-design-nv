"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PhotoLightboxItem } from "@/components/photo/PhotoLightbox";

const PhotoLightbox = dynamic(() => import("@/components/photo/PhotoLightbox"), {
  ssr: false,
});

type GalleryItem = {
  id: string;
  url: string;
  secureUrl: string;
  publicId: string | null;
  kind: "IMAGE" | "VIDEO";
  alt: string | null;
  title: string | null;
  description: string | null;
  width: number | null;
  height: number | null;
  service: string | null;
  area: string | null;
  project: {
    title: string;
    slug: string;
    location: string | null;
    serviceSlug: string | null;
    areaSlug: string | null;
  } | null;
};

type FilterFacets = {
  services: { slug: string; label: string }[];
  areas: { slug: string; label: string }[];
  materials: { label: string; count: number }[];
};

type ActiveFilters = {
  service: string | null;
  area: string | null;
  material: string | null;
};

const PAGE_SIZE = 60;

function readFiltersFromUrl(): ActiveFilters {
  if (typeof window === "undefined") {
    return { service: null, area: null, material: null };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    service: params.get("service"),
    area: params.get("area"),
    material: params.get("material"),
  };
}

function writeFiltersToUrl(filters: ActiveFilters) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const keys: (keyof ActiveFilters)[] = ["service", "area", "material"];
  for (const key of keys) {
    const value = filters[key];
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  // Also drop the ?photo= deep-link when filters change — the active photo
  // wouldn't necessarily be in the new filtered pool.
  url.searchParams.delete("photo");
  url.searchParams.delete("cursor");
  window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
}

function buildApiUrl(filters: ActiveFilters, cursor: string | null) {
  const params = new URLSearchParams();
  params.set("limit", String(PAGE_SIZE));
  if (filters.service) params.set("service", filters.service);
  if (filters.area) params.set("area", filters.area);
  if (filters.material) params.set("material", filters.material);
  if (cursor) params.set("cursor", cursor);
  return `/api/portfolio-grid?${params.toString()}`;
}

export default function FilterableGallery({ facets }: { facets: FilterFacets }) {
  const [filters, setFilters] = useState<ActiveFilters>({ service: null, area: null, material: null });
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  // Hydrate filters from URL on mount
  useEffect(() => {
    setFilters(readFiltersFromUrl());
  }, []);

  // Fetch whenever filters change
  const fetchPage = useCallback(
    async (nextFilters: ActiveFilters, nextCursor: string | null, append: boolean) => {
      setIsLoading(true);
      try {
        const res = await fetch(buildApiUrl(nextFilters, nextCursor), {
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as {
          ok?: boolean;
          items?: GalleryItem[];
          nextCursor?: string | null;
        } | GalleryItem[];
        const pageItems = Array.isArray(body) ? body : (body.items ?? []);
        const nextPageCursor = Array.isArray(body) ? null : (body.nextCursor ?? null);
        setItems((prev) => (append ? [...prev, ...pageItems] : pageItems));
        setCursor(nextPageCursor);
      } catch {
        if (!append) setItems([]);
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void fetchPage(filters, null, false);
  }, [filters, fetchPage]);

  // Infinite scroll via IntersectionObserver on the "load more" sentinel
  useEffect(() => {
    if (!cursor || isLoading) return;
    const node = loadMoreRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          void fetchPage(filters, cursor, true);
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [cursor, isLoading, filters, fetchPage]);

  const setFilter = useCallback(
    (key: keyof ActiveFilters, value: string | null) => {
      setFilters((prev) => {
        const next = { ...prev, [key]: prev[key] === value ? null : value };
        writeFiltersToUrl(next);
        return next;
      });
    },
    [],
  );

  const clearFilters = useCallback(() => {
    setFilters({ service: null, area: null, material: null });
    writeFiltersToUrl({ service: null, area: null, material: null });
  }, []);

  const hasActiveFilters = Boolean(filters.service || filters.area || filters.material);

  // Build lightbox items from the currently-displayed pool
  const lightboxItems: PhotoLightboxItem[] = useMemo(
    () =>
      items.map((it) => ({
        id: it.id,
        publicId: it.publicId ?? it.id,
        kind: it.kind,
        secureUrl: it.secureUrl,
        width: it.width,
        height: it.height,
        alt: it.alt,
        title: it.title ?? it.project?.title ?? null,
        description: it.description,
        descriptionShort: null,
        service: it.service,
        area: it.area ?? it.project?.location ?? null,
      })),
    [items],
  );

  return (
    <div className="mt-8">
      <FilterChips
        facets={facets}
        filters={filters}
        onToggle={setFilter}
        onClear={clearFilters}
        hasActive={hasActiveFilters}
        resultCount={items.length}
      />

      {items.length === 0 && !isLoading ? (
        <div className="mt-10 rounded-xl border border-gray-200 bg-cream p-8 text-center">
          <p className="text-gray-mid">
            {hasActiveFilters
              ? "No photos match your filters yet."
              : "No published photos yet."}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="font-ui mt-4 inline-flex rounded-sm bg-red px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:opacity-90"
            >
              Clear filters
            </button>
          )}
          {!hasActiveFilters && (
            <Link
              href="/quote"
              className="font-ui mt-4 inline-block text-sm font-semibold text-red"
            >
              Start with a Quote →
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLightboxIndex(i)}
              aria-label={`Open ${item.title || item.alt || "photo"} full-screen`}
              className="group relative aspect-square cursor-zoom-in overflow-hidden rounded-xl bg-gray-100 outline-none focus-visible:ring-2 focus-visible:ring-red focus-visible:ring-offset-2"
            >
              {item.kind === "VIDEO" ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.secureUrl
                      .replace("/video/upload/", "/image/upload/f_auto,q_auto/")
                      .replace(/\.(mp4|mov|webm)$/i, ".jpg")}
                    alt={item.alt ?? item.title ?? "Project video"}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </div>
                  </div>
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.url}
                  alt={item.alt ?? item.title ?? ""}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  loading="lazy"
                />
              )}
              {(item.service || item.area) && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent p-2 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                  {item.service && (
                    <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                      {item.service}
                    </span>
                  )}
                </div>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Infinite-scroll sentinel */}
      {cursor && (
        <div ref={loadMoreRef} className="mt-8 flex justify-center py-6">
          <button
            type="button"
            onClick={() => void fetchPage(filters, cursor, true)}
            disabled={isLoading}
            className="font-ui rounded-sm border border-gray-200 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-gray-mid transition hover:border-red hover:text-red disabled:opacity-50"
          >
            {isLoading ? "Loading..." : "Load more"}
          </button>
        </div>
      )}
      {!cursor && items.length > 0 && !isLoading && (
        <p className="mt-8 text-center font-ui text-xs uppercase tracking-wider text-gray-mid">
          You&apos;ve reached the end.
        </p>
      )}

      <PhotoLightbox
        items={lightboxItems}
        activeIndex={lightboxIndex ?? 0}
        isOpen={lightboxIndex !== null}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={(i) => setLightboxIndex(i)}
      />
    </div>
  );
}

function FilterChips({
  facets,
  filters,
  onToggle,
  onClear,
  hasActive,
  resultCount,
}: {
  facets: FilterFacets;
  filters: ActiveFilters;
  onToggle: (key: keyof ActiveFilters, value: string) => void;
  onClear: () => void;
  hasActive: boolean;
  resultCount: number;
}) {
  return (
    <div className="space-y-3">
      <ChipRow
        label="Service"
        options={facets.services.map((s) => ({ value: s.slug, label: s.label }))}
        active={filters.service}
        onToggle={(v) => onToggle("service", v)}
      />
      {facets.areas.length > 0 && (
        <ChipRow
          label="Area"
          options={facets.areas.map((a) => ({ value: a.slug, label: a.label }))}
          active={filters.area}
          onToggle={(v) => onToggle("area", v)}
        />
      )}
      {facets.materials.length > 0 && (
        <ChipRow
          label="Material"
          options={facets.materials.map((m) => ({ value: m.label, label: m.label }))}
          active={filters.material}
          onToggle={(v) => onToggle("material", v)}
        />
      )}
      <div className="flex items-center justify-between pt-2 text-xs text-gray-mid">
        <span>
          {resultCount === 0 ? "0 photos" : `Showing ${resultCount} photo${resultCount === 1 ? "" : "s"}`}
        </span>
        {hasActive && (
          <button
            type="button"
            onClick={onClear}
            className="font-ui rounded-sm border border-gray-200 px-3 py-1 font-semibold uppercase tracking-wider text-gray-mid transition hover:border-red hover:text-red"
          >
            Clear all
          </button>
        )}
      </div>
    </div>
  );
}

function ChipRow({
  label,
  options,
  active,
  onToggle,
}: {
  label: string;
  options: { value: string; label: string }[];
  active: string | null;
  onToggle: (value: string) => void;
}) {
  if (options.length === 0) return null;
  return (
    <div className="flex items-center gap-3">
      <span className="font-ui w-20 flex-shrink-0 text-[10px] uppercase tracking-wider text-gray-mid">
        {label}
      </span>
      <div className="flex-1 overflow-x-auto">
        <div className="flex gap-2 pb-1">
          {options.map((opt) => {
            const isActive = active === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onToggle(opt.value)}
                className={`font-ui flex-shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${
                  isActive
                    ? "border-red bg-red text-white"
                    : "border-gray-200 bg-white text-charcoal hover:border-red hover:text-red"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
