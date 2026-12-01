"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PhotoLightboxItem } from "@/components/photo/PhotoLightbox";

const PhotoLightbox = dynamic(() => import("@/components/photo/PhotoLightbox"), {
  ssr: false,
});

type SearchItem = {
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
  distance?: number;
};

type SearchResponse = {
  ok: boolean;
  items: SearchItem[];
  mode: "semantic" | "fallback" | "empty";
};

const EXAMPLE_QUERIES = [
  "white oak kitchen with waterfall island",
  "built-ins around a fireplace",
  "modern farmhouse cabinets",
  "walnut floating shelves",
  "feature wall with LED lighting",
  "mid-century entertainment center",
];

export default function SearchResults({ initialQuery }: { initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [items, setItems] = useState<SearchItem[]>([]);
  const [mode, setMode] = useState<"semantic" | "fallback" | "empty" | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const runSearch = useCallback(async (q: string) => {
    setError(null);
    if (!q.trim()) {
      setItems([]);
      setMode(null);
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=60`, {
        cache: "no-store",
      });
      if (res.status === 429) {
        setError("Too many searches too fast. Give it a few seconds and try again.");
        setItems([]);
        setMode(null);
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as SearchResponse;
      setItems(body.items ?? []);
      setMode(body.mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
      setItems([]);
      setMode(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Run initial search on mount if we arrived with a query in the URL
  useEffect(() => {
    if (initialQuery) {
      void runSearch(initialQuery);
    }
  }, [initialQuery, runSearch]);

  const onSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const q = query.trim();
      setSubmittedQuery(q);
      // Update URL so the search is shareable + back-button works
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        if (q) url.searchParams.set("q", q);
        else url.searchParams.delete("q");
        window.history.pushState({}, "", `${url.pathname}${url.search}`);
      }
      void runSearch(q);
    },
    [query, runSearch],
  );

  const onExampleClick = useCallback(
    (example: string) => {
      setQuery(example);
      setSubmittedQuery(example);
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("q", example);
        window.history.pushState({}, "", `${url.pathname}${url.search}`);
      }
      void runSearch(example);
    },
    [runSearch],
  );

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
        title: it.title,
        description: it.description,
        descriptionShort: null,
        service: it.service,
        area: it.area,
      })),
    [items],
  );

  return (
    <div className="mt-6">
      <form onSubmit={onSubmit} className="flex gap-2">
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Describe what you’re looking for — try “white oak kitchen island”"
          aria-label="Search photos"
          className="flex-1 rounded-sm border border-gray-200 bg-white px-4 py-3 text-base text-charcoal outline-none transition focus:border-red"
          autoFocus
        />
        <button
          type="submit"
          disabled={isLoading || !query.trim()}
          className="font-ui rounded-sm bg-red px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {isLoading ? "Searching..." : "Search"}
        </button>
      </form>

      {!submittedQuery && !isLoading && (
        <div className="mt-6 rounded-xl border border-gray-200 bg-cream p-5">
          <p className="font-ui text-xs uppercase tracking-wider text-gray-mid">
            Try one of these
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLE_QUERIES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => onExampleClick(ex)}
                className="font-ui rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs text-charcoal transition hover:border-red hover:text-red"
              >
                {ex}
              </button>
            ))}
          </div>
          <p className="mt-4 text-sm leading-6 text-gray-mid">
            Search understands style, materials, rooms, and neighborhoods — not just exact
            words. Describe the feeling of what you want.
          </p>
        </div>
      )}

      {error && (
        <div className="mt-6 rounded-xl border border-red/20 bg-red/5 p-4 text-sm text-red">
          {error}
        </div>
      )}

      {submittedQuery && !isLoading && items.length === 0 && mode && !error && (
        <div className="mt-6 rounded-xl border border-gray-200 bg-cream p-6 text-center">
          <p className="text-gray-mid">
            No results for &ldquo;{submittedQuery}&rdquo;.
          </p>
          <p className="mt-2 text-sm text-gray-mid">
            Try a different style, service, or material.
          </p>
        </div>
      )}

      {items.length > 0 && (
        <>
          <div className="mt-4 flex items-center justify-between text-xs text-gray-mid">
            <span>
              {items.length} result{items.length === 1 ? "" : "s"} for &ldquo;{submittedQuery}&rdquo;
            </span>
            {mode === "semantic" && (
              <span
                className="font-ui rounded-full border border-gray-200 bg-white px-2 py-0.5 uppercase tracking-wider"
                title="Matched by meaning, not just exact words"
              >
                ✨ AI match
              </span>
            )}
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
                        .replace(/\.(mp4|mov|webm|m4v|mkv|hevc)$/i, ".jpg")}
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
              </button>
            ))}
          </div>
        </>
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
