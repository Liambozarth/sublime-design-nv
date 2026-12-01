"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Grid3x3, LayoutGrid, SlidersHorizontal } from "lucide-react";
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

type JobItem = {
  id: string;
  slug: string;
  title: string;
  serviceSlug: string | null;
  areaSlug: string | null;
  location: string | null;
  photoCount: number;
  hero: {
    id: string;
    publicId: string;
    secureUrl: string;
    alt: string | null;
    title: string | null;
    width: number | null;
    height: number | null;
  } | null;
  photos: Array<{
    id: string;
    publicId: string;
    secureUrl: string;
    alt: string | null;
    title: string | null;
    description: string | null;
    kind: "IMAGE" | "VIDEO";
    width: number | null;
    height: number | null;
    service: string | null;
    area: string | null;
  }>;
};

export type FilterFacets = {
  services: { slug: string; label: string }[];
  finishes?: { slug: string; label: string; count: number }[];
  colors?: { slug: string; label: string; count: number }[];
  areas: { slug: string; label: string }[];
  materials: { label: string; count: number }[];
};

type ActiveFilters = {
  service: string | null;
  finish: string | null;
  color: string | null;
  area: string | null;
  material: string | null;
};

const EMPTY_FILTERS: ActiveFilters = {
  service: null,
  finish: null,
  color: null,
  area: null,
  material: null,
};

const PAGE_SIZE = 60;
const JOBS_PAGE_SIZE = 24;

type ViewMode = "jobs" | "photos";

type Props = {
  facets: FilterFacets;
  /** When set, pins the Service filter to this slug. Hides the Service chip row. */
  lockedService?: string | null;
  /** Default view mode. Public gallery opens in "photos" by default (Sprint 21.1). */
  defaultView?: ViewMode;
  /** Hide the view-mode toggle (used on service pages where we only show one view). */
  hideViewToggle?: boolean;
};

function readFiltersFromUrl(): ActiveFilters {
  if (typeof window === "undefined") return { ...EMPTY_FILTERS };
  const params = new URLSearchParams(window.location.search);
  return {
    service: params.get("service"),
    finish: params.get("finish"),
    color: params.get("color"),
    area: params.get("area"),
    material: params.get("material"),
  };
}

function writeFiltersToUrl(filters: ActiveFilters, view: ViewMode | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const keys: (keyof ActiveFilters)[] = ["service", "finish", "color", "area", "material"];
  for (const key of keys) {
    const value = filters[key];
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (view) url.searchParams.set("view", view);
  else url.searchParams.delete("view");
  url.searchParams.delete("photo");
  url.searchParams.delete("cursor");
  window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
}

function buildPhotosUrl(filters: ActiveFilters, cursor: string | null) {
  const params = new URLSearchParams();
  params.set("limit", String(PAGE_SIZE));
  (Object.keys(filters) as (keyof ActiveFilters)[]).forEach((k) => {
    if (filters[k]) params.set(k, filters[k] as string);
  });
  if (cursor) params.set("cursor", cursor);
  return `/api/portfolio-grid?${params.toString()}`;
}

function buildJobsUrl(filters: ActiveFilters, cursor: string | null) {
  const params = new URLSearchParams();
  params.set("limit", String(JOBS_PAGE_SIZE));
  (Object.keys(filters) as (keyof ActiveFilters)[]).forEach((k) => {
    if (filters[k]) params.set(k, filters[k] as string);
  });
  if (cursor) params.set("cursor", cursor);
  return `/api/portfolio-grid/jobs?${params.toString()}`;
}

export default function FilterableGallery({
  facets,
  lockedService = null,
  defaultView = "photos",
  hideViewToggle = false,
}: Props) {
  const [filters, setFilters] = useState<ActiveFilters>(() => ({
    ...EMPTY_FILTERS,
    service: lockedService,
  }));
  const [view, setView] = useState<ViewMode>(defaultView);
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  // Hydrate from URL on mount (respecting lockedService)
  useEffect(() => {
    const url = readFiltersFromUrl();
    setFilters({ ...url, service: lockedService ?? url.service });
    if (typeof window !== "undefined") {
      const urlView = new URLSearchParams(window.location.search).get("view");
      if (urlView === "jobs" || urlView === "photos") setView(urlView);
    }
  }, [lockedService]);

  // ── Photos view state ─────────────────────────────────────
  const [photos, setPhotos] = useState<GalleryItem[]>([]);
  const [photosCursor, setPhotosCursor] = useState<string | null>(null);
  const [photosLoading, setPhotosLoading] = useState(false);
  const [photoLightboxIndex, setPhotoLightboxIndex] = useState<number | null>(null);
  const photoLoadMoreRef = useRef<HTMLDivElement | null>(null);

  // ── Jobs view state ───────────────────────────────────────
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [jobsCursor, setJobsCursor] = useState<string | null>(null);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [openJob, setOpenJob] = useState<{ jobIndex: number; photoIndex: number } | null>(null);
  const jobsLoadMoreRef = useRef<HTMLDivElement | null>(null);

  // ── Fetch photos page ─────────────────────────────────────
  const fetchPhotosPage = useCallback(
    async (nextFilters: ActiveFilters, cursor: string | null, append: boolean) => {
      setPhotosLoading(true);
      try {
        const res = await fetch(buildPhotosUrl(nextFilters, cursor), { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as
          | { ok?: boolean; items?: GalleryItem[]; nextCursor?: string | null }
          | GalleryItem[];
        const items = Array.isArray(body) ? body : body.items ?? [];
        const next = Array.isArray(body) ? null : body.nextCursor ?? null;
        setPhotos((prev) => (append ? [...prev, ...items] : items));
        setPhotosCursor(next);
      } catch {
        if (!append) setPhotos([]);
      } finally {
        setPhotosLoading(false);
      }
    },
    [],
  );

  // ── Fetch jobs page ───────────────────────────────────────
  const fetchJobsPage = useCallback(
    async (nextFilters: ActiveFilters, cursor: string | null, append: boolean) => {
      setJobsLoading(true);
      try {
        const res = await fetch(buildJobsUrl(nextFilters, cursor), { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as {
          ok?: boolean;
          items?: JobItem[];
          nextCursor?: string | null;
        };
        const items = body.items ?? [];
        setJobs((prev) => (append ? [...prev, ...items] : items));
        setJobsCursor(body.nextCursor ?? null);
      } catch {
        if (!append) setJobs([]);
      } finally {
        setJobsLoading(false);
      }
    },
    [],
  );

  // Refetch when filters OR view changes
  useEffect(() => {
    if (view === "photos") void fetchPhotosPage(filters, null, false);
    else void fetchJobsPage(filters, null, false);
  }, [filters, view, fetchPhotosPage, fetchJobsPage]);

  // Infinite scroll for photos view
  useEffect(() => {
    if (view !== "photos" || !photosCursor || photosLoading) return;
    const node = photoLoadMoreRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          void fetchPhotosPage(filters, photosCursor, true);
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [view, photosCursor, photosLoading, filters, fetchPhotosPage]);

  // Infinite scroll for jobs view
  useEffect(() => {
    if (view !== "jobs" || !jobsCursor || jobsLoading) return;
    const node = jobsLoadMoreRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          void fetchJobsPage(filters, jobsCursor, true);
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [view, jobsCursor, jobsLoading, filters, fetchJobsPage]);

  // ── Filter helpers ───────────────────────────────────────
  const setFilter = useCallback(
    (key: keyof ActiveFilters, value: string | null) => {
      if (key === "service" && lockedService) return; // immutable on service pages
      setFilters((prev) => {
        const next = { ...prev, [key]: prev[key] === value ? null : value };
        writeFiltersToUrl(next, view);
        return next;
      });
    },
    [lockedService, view],
  );

  const clearFilters = useCallback(() => {
    const base: ActiveFilters = { ...EMPTY_FILTERS, service: lockedService };
    setFilters(base);
    writeFiltersToUrl(base, view);
  }, [lockedService, view]);

  const changeView = useCallback(
    (next: ViewMode) => {
      setView(next);
      writeFiltersToUrl(filters, next);
    },
    [filters],
  );

  // hasActive excludes lockedService — only *user-selected* filters count as "active".
  const hasActiveFilters =
    (filters.service && filters.service !== lockedService) ||
    Boolean(filters.finish || filters.color || filters.area || filters.material);

  // Build lightbox items for Photos view
  const photoLightboxItems: PhotoLightboxItem[] = useMemo(
    () =>
      photos.map((it) => ({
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
    [photos],
  );

  // Build lightbox items for currently open Job (Jobs view)
  const openJobLightboxItems: PhotoLightboxItem[] = useMemo(() => {
    if (!openJob) return [];
    const job = jobs[openJob.jobIndex];
    if (!job) return [];
    return job.photos.map((p) => ({
      id: p.id,
      publicId: p.publicId,
      kind: p.kind,
      secureUrl: p.secureUrl,
      width: p.width,
      height: p.height,
      alt: p.alt,
      title: p.title ?? job.title,
      description: p.description,
      descriptionShort: null,
      service: p.service ?? job.serviceSlug,
      area: p.area ?? job.areaSlug ?? job.location,
    }));
  }, [openJob, jobs]);

  return (
    <div className="mt-6">
      {/* ── View toggle + filter row ─────────────────────────────── */}
      <FilterBar
        facets={facets}
        filters={filters}
        lockedService={lockedService}
        view={view}
        hideViewToggle={hideViewToggle}
        onChangeView={changeView}
        onToggleFilter={setFilter}
        onClear={clearFilters}
        hasActive={Boolean(hasActiveFilters)}
        showMoreFilters={showMoreFilters}
        setShowMoreFilters={setShowMoreFilters}
        resultCount={view === "photos" ? photos.length : jobs.length}
      />

      {/* ── Jobs view (default) ────────────────────────────────── */}
      {view === "jobs" && (
        <>
          {jobs.length === 0 && !jobsLoading ? (
            <EmptyState hasActive={Boolean(hasActiveFilters)} onClear={clearFilters} />
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {jobs.map((job, jobIdx) => (
                <JobCard
                  key={job.id}
                  job={job}
                  onOpen={(photoIdx) => setOpenJob({ jobIndex: jobIdx, photoIndex: photoIdx })}
                />
              ))}
            </div>
          )}
          {jobsCursor && (
            <div ref={jobsLoadMoreRef} className="mt-8 flex justify-center py-6">
              <button
                type="button"
                onClick={() => void fetchJobsPage(filters, jobsCursor, true)}
                disabled={jobsLoading}
                className="font-ui rounded-sm border border-gray-200 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-gray-mid hover:border-red hover:text-red disabled:opacity-50"
              >
                {jobsLoading ? "Loading..." : "Load more jobs"}
              </button>
            </div>
          )}
        </>
      )}

      {/* ── Photos view ────────────────────────────────────────── */}
      {view === "photos" && (
        <>
          {photos.length === 0 && !photosLoading ? (
            <EmptyState hasActive={Boolean(hasActiveFilters)} onClear={clearFilters} />
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {photos.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPhotoLightboxIndex(i)}
                  aria-label={`Open ${item.title || item.alt || "photo"} full-screen`}
                  className="group relative aspect-square cursor-zoom-in overflow-hidden rounded-lg bg-gray-100 outline-none focus-visible:ring-2 focus-visible:ring-red focus-visible:ring-offset-2"
                >
                  {item.kind === "VIDEO" ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.secureUrl
                          .replace("/video/upload/", "/image/upload/f_auto,q_auto/")
                          .replace(/\.(mp4|mov|webm|m4v|mkv|hevc)$/i, ".jpg")}
                        alt={item.alt ?? item.title ?? "Project video"}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                      />
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                        </div>
                      </div>
                    </>
                  ) : (
                    <ResilientImg
                      src={item.url}
                      publicId={item.publicId ?? item.id}
                      alt={item.alt ?? item.title ?? ""}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                </button>
              ))}
            </div>
          )}
          {photosCursor && (
            <div ref={photoLoadMoreRef} className="mt-8 flex justify-center py-6">
              <button
                type="button"
                onClick={() => void fetchPhotosPage(filters, photosCursor, true)}
                disabled={photosLoading}
                className="font-ui rounded-sm border border-gray-200 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-gray-mid hover:border-red hover:text-red disabled:opacity-50"
              >
                {photosLoading ? "Loading..." : "Load more"}
              </button>
            </div>
          )}
        </>
      )}

      {/* ── Lightbox (photos view) ───────────────────────────── */}
      <PhotoLightbox
        items={photoLightboxItems}
        activeIndex={photoLightboxIndex ?? 0}
        isOpen={photoLightboxIndex !== null}
        onClose={() => setPhotoLightboxIndex(null)}
        onIndexChange={(i) => setPhotoLightboxIndex(i)}
      />

      {/* ── Lightbox (jobs view — scoped to one job) ────────── */}
      <PhotoLightbox
        items={openJobLightboxItems}
        activeIndex={openJob?.photoIndex ?? 0}
        isOpen={openJob !== null && openJobLightboxItems.length > 0}
        onClose={() => setOpenJob(null)}
        onIndexChange={(i) =>
          setOpenJob((prev) => (prev ? { ...prev, photoIndex: i } : prev))
        }
        urlParam="jobPhoto"
      />
    </div>
  );
}

// ── ResilientImg: img with a Cloudinary-transform fallback ────────
// Some older uploads 404 on the raw secureUrl path but succeed through
// a Cloudinary f_auto,q_auto transform. On the first error, retry via
// the transform URL built from the publicId.
function ResilientImg({
  src,
  publicId,
  alt,
  className,
}: {
  src: string;
  publicId: string;
  alt: string;
  className?: string;
}) {
  const [currentSrc, setCurrentSrc] = useState(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setCurrentSrc(src);
    setFailed(false);
  }, [src]);

  const handleError = useCallback(() => {
    if (failed) return;
    // Build a Cloudinary transform URL from the publicId as a fallback.
    // If the original src is already Cloudinary, extract its cloud name;
    // otherwise fall back to NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME at runtime.
    const match = src.match(/res\.cloudinary\.com\/([^/]+)\/(image|video)\/upload\//);
    if (match && publicId) {
      const cloud = match[1];
      const kind = match[2];
      const path = kind === "video" ? "image/upload" : "image/upload";
      const transformed = `https://res.cloudinary.com/${cloud}/${path}/f_auto,q_auto/${publicId}.jpg`;
      setFailed(true);
      setCurrentSrc(transformed);
    } else {
      setFailed(true);
    }
  }, [src, publicId, failed]);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={currentSrc}
      alt={alt}
      className={className}
      loading="lazy"
      onError={handleError}
    />
  );
}

// ── Job card ──────────────────────────────────────────────────────
function JobCard({ job, onOpen }: { job: JobItem; onOpen: (photoIndex: number) => void }) {
  const hero = job.hero;
  // Thumbnails: skip the hero, take up to 4 more
  const thumbs = job.photos
    .filter((p) => (hero ? p.id !== hero.id : true))
    .slice(0, 4);
  const extra = Math.max(0, job.photoCount - 1 - thumbs.length);

  return (
    <div className="group overflow-hidden rounded-xl border border-gray-200 bg-white transition hover:shadow-lg">
      {/* Hero */}
      {hero && (
        <button
          type="button"
          onClick={() => onOpen(0)}
          aria-label={`Open ${job.title} photos full-screen`}
          className="relative block aspect-[4/3] w-full cursor-zoom-in overflow-hidden bg-gray-100"
        >
          <ResilientImg
            src={hero.secureUrl}
            publicId={hero.publicId}
            alt={hero.alt ?? job.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          />
          {job.photoCount > 1 && (
            <div className="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
              {job.photoCount} photos
            </div>
          )}
        </button>
      )}

      {/* Title + meta */}
      <div className="px-3 pt-3">
        <h3 className="font-display text-base text-charcoal transition group-hover:text-red">
          {job.title}
        </h3>
        <div className="mt-1 flex items-center gap-2 text-xs text-gray-mid">
          {job.serviceSlug && (
            <span className="rounded-full border border-gray-200 px-2 py-0.5 text-[10px] uppercase tracking-wider">
              {job.serviceSlug.replace(/-/g, " ")}
            </span>
          )}
          {job.location && <span>{job.location}</span>}
        </div>
      </div>

      {/* Thumbnail pills */}
      {thumbs.length > 0 && (
        <div className="flex gap-1.5 px-3 pb-3 pt-2.5">
          {thumbs.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onOpen(i + 1)}
              aria-label={`Open photo ${i + 2} full-screen`}
              className="relative h-14 w-14 flex-shrink-0 overflow-hidden rounded-md bg-gray-100 outline-none focus-visible:ring-2 focus-visible:ring-red"
            >
              <ResilientImg
                src={p.secureUrl}
                publicId={p.publicId}
                alt={p.alt ?? ""}
                className="h-full w-full object-cover"
              />
            </button>
          ))}
          {extra > 0 && (
            <button
              type="button"
              onClick={() => onOpen(0)}
              className="flex h-14 flex-1 items-center justify-center rounded-md bg-cream text-xs font-medium text-gray-mid hover:text-red"
            >
              +{extra} more
            </button>
          )}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-gray-100 px-3 py-2 text-xs">
        <Link
          href={`/projects/${job.slug}`}
          className="text-red hover:underline"
        >
          Full project →
        </Link>
      </div>
    </div>
  );
}

// ── Empty state ──────────────────────────────────────────────────
function EmptyState({ hasActive, onClear }: { hasActive: boolean; onClear: () => void }) {
  return (
    <div className="mt-10 rounded-xl border border-gray-200 bg-cream p-8 text-center">
      <p className="text-gray-mid">
        {hasActive ? "No photos match your filters yet." : "No published photos yet."}
      </p>
      {hasActive ? (
        <button
          type="button"
          onClick={onClear}
          className="font-ui mt-4 inline-flex rounded-sm bg-red px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:opacity-90"
        >
          Clear filters
        </button>
      ) : (
        <Link
          href="/quote"
          className="font-ui mt-4 inline-block text-sm font-semibold text-red"
        >
          Start with a Quote →
        </Link>
      )}
    </div>
  );
}

// ── Filter bar: view toggle + Service chips + Finish/Color chips + More filters ──
function FilterBar({
  facets,
  filters,
  lockedService,
  view,
  hideViewToggle,
  onChangeView,
  onToggleFilter,
  onClear,
  hasActive,
  showMoreFilters,
  setShowMoreFilters,
  resultCount,
}: {
  facets: FilterFacets;
  filters: ActiveFilters;
  lockedService: string | null;
  view: ViewMode;
  hideViewToggle: boolean;
  onChangeView: (v: ViewMode) => void;
  onToggleFilter: (key: keyof ActiveFilters, value: string) => void;
  onClear: () => void;
  hasActive: boolean;
  showMoreFilters: boolean;
  setShowMoreFilters: (v: boolean) => void;
  resultCount: number;
}) {
  const hasMoreFilters =
    facets.areas.length > 0 || facets.materials.length > 0;
  const showService = !lockedService;
  const showFinish = (facets.finishes?.length ?? 0) > 0;
  const showColor = (facets.colors?.length ?? 0) > 0;

  return (
    <div className="space-y-4">
      {/* Top row: view toggle + More filters + Clear */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!hideViewToggle && (
            <div className="inline-flex overflow-hidden rounded-full border border-gray-200 bg-white">
              <button
                type="button"
                onClick={() => onChangeView("jobs")}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition ${
                  view === "jobs"
                    ? "bg-charcoal text-white"
                    : "text-gray-mid hover:text-charcoal"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> By Job
              </button>
              <button
                type="button"
                onClick={() => onChangeView("photos")}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition ${
                  view === "photos"
                    ? "bg-charcoal text-white"
                    : "text-gray-mid hover:text-charcoal"
                }`}
              >
                <Grid3x3 className="h-3.5 w-3.5" /> All Photos
              </button>
            </div>
          )}
          <span className="text-xs text-gray-mid">
            {view === "jobs"
              ? `${resultCount} ${resultCount === 1 ? "job" : "jobs"}`
              : `${resultCount} ${resultCount === 1 ? "photo" : "photos"}`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {hasMoreFilters && (
            <button
              type="button"
              onClick={() => setShowMoreFilters(!showMoreFilters)}
              className="font-ui inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-charcoal transition hover:border-red hover:text-red"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> More filters
              <ChevronDown
                className={`h-3 w-3 transition-transform ${showMoreFilters ? "rotate-180" : ""}`}
              />
            </button>
          )}
          {hasActive && (
            <button
              type="button"
              onClick={onClear}
              className="font-ui rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-gray-mid transition hover:border-red hover:text-red"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Service row — hero filter, scrollable */}
      {showService && (
        <ChipScroll
          options={facets.services.map((s) => ({ value: s.slug, label: s.label }))}
          active={filters.service}
          onToggle={(v) => onToggleFilter("service", v)}
          size="lg"
        />
      )}

      {/* Finish + Color row — secondary */}
      {(showFinish || showColor) && (
        <div className="flex flex-wrap gap-1.5">
          {showFinish &&
            facets.finishes!.map((f) => {
              const isActive = filters.finish === f.slug;
              return (
                <button
                  key={`f-${f.slug}`}
                  type="button"
                  onClick={() => onToggleFilter("finish", f.slug)}
                  className={`font-ui rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    isActive
                      ? "border-red bg-red text-white"
                      : "border-gray-200 bg-white text-charcoal hover:border-red hover:text-red"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          {showColor &&
            facets.colors!.map((c) => {
              const isActive = filters.color === c.slug;
              return (
                <button
                  key={`c-${c.slug}`}
                  type="button"
                  onClick={() => onToggleFilter("color", c.slug)}
                  className={`font-ui rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    isActive
                      ? "border-red bg-red text-white"
                      : "border-gray-200 bg-white text-charcoal hover:border-red hover:text-red"
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
        </div>
      )}

      {/* More filters: Area + Material, collapsed by default */}
      {showMoreFilters && hasMoreFilters && (
        <div className="space-y-2 rounded-lg border border-gray-200 bg-cream p-3">
          {facets.areas.length > 0 && (
            <ChipScroll
              label="Area"
              options={facets.areas.map((a) => ({ value: a.slug, label: a.label }))}
              active={filters.area}
              onToggle={(v) => onToggleFilter("area", v)}
              size="sm"
            />
          )}
          {facets.materials.length > 0 && (
            <ChipScroll
              label="Material"
              options={facets.materials.map((m) => ({ value: m.label, label: m.label }))}
              active={filters.material}
              onToggle={(v) => onToggleFilter("material", v)}
              size="sm"
            />
          )}
        </div>
      )}
    </div>
  );
}

function ChipScroll({
  label,
  options,
  active,
  onToggle,
  size,
}: {
  label?: string;
  options: { value: string; label: string }[];
  active: string | null;
  onToggle: (value: string) => void;
  size: "sm" | "lg";
}) {
  if (options.length === 0) return null;
  const chipClass =
    size === "lg"
      ? "font-ui flex-shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold tracking-wide transition"
      : "font-ui flex-shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition";

  return (
    <div className="flex items-center gap-2">
      {label && (
        <span className="font-ui flex-shrink-0 text-[10px] uppercase tracking-wider text-gray-mid">
          {label}
        </span>
      )}
      <div className="scrollbar-none flex-1 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        <div className="flex gap-1.5 pb-1">
          {options.map((opt) => {
            const isActive = active === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onToggle(opt.value)}
                className={`${chipClass} ${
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
