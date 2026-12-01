"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import type { PhotoLightboxItem } from "@/components/photo/PhotoLightbox";

const PhotoLightbox = dynamic(() => import("@/components/photo/PhotoLightbox"), {
  ssr: false,
});

type Photo = {
  id: string;
  publicId: string;
  secureUrl: string;
  kind: "IMAGE" | "VIDEO";
  alt: string | null;
  title: string | null;
  description: string | null;
  width: number | null;
  height: number | null;
};

export type ProjectTile = {
  id: string;
  slug: string;
  title: string;
  location: string | null;
  areaSlug: string | null;
  hero: {
    url: string;
    publicId: string;
    alt: string | null;
    width: number | null;
    height: number | null;
  } | null;
  photos: Photo[];
  photoCount: number;
};

/**
 * Pinterest-style 2-up masonry of PROJECT hero images. One tile per job.
 *
 * Behavior:
 * - Project tiles (id NOT prefixed with "asset:") → click NAVIGATES to
 *   /projects/[slug] for the full project detail page with every photo.
 * - Orphan-photo tiles (id starts with "asset:") → click opens an inline
 *   lightbox since there's no project detail page for a loose photo.
 *   These only appear when a service has published photos but zero
 *   assembled Projects in admin.
 *
 * Sprint 21.3.
 */
export default function CategoryProjectGrid({ tiles }: { tiles: ProjectTile[] }) {
  const [openTileIndex, setOpenTileIndex] = useState<number | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);

  const openOrphanLightbox = useCallback((tileIdx: number) => {
    setOpenTileIndex(tileIdx);
    setPhotoIndex(0);
  }, []);

  const closeLightbox = useCallback(() => {
    setOpenTileIndex(null);
  }, []);

  // Build lightbox items only for orphan tiles (projects navigate away)
  const lightboxItems: PhotoLightboxItem[] = useMemo(() => {
    if (openTileIndex === null) return [];
    const tile = tiles[openTileIndex];
    if (!tile) return [];
    return tile.photos.map((p) => ({
      id: p.id,
      publicId: p.publicId,
      kind: p.kind,
      secureUrl: p.secureUrl,
      width: p.width,
      height: p.height,
      alt: p.alt,
      title: p.title ?? tile.title,
      description: p.description,
      descriptionShort: null,
      service: null,
      area: tile.location,
    }));
  }, [openTileIndex, tiles]);

  return (
    <>
      {/* CSS columns gives the classic Pinterest masonry — tiles keep their
          natural aspect ratio. More columns on wider screens so more jobs
          are visible at once (Sprint 21.4). */}
      <div
        className="columns-2 gap-2 sm:columns-3 sm:gap-3 lg:columns-4 xl:columns-5"
        style={{ columnFill: "balance" }}
      >
        {tiles.map((tile, i) => {
          // "asset:…" and "location:…" tiles are virtual (no real Project
          // page to navigate to). Those open the inline lightbox with
          // every photo in the tile's group. Real Project tiles link out
          // to /projects/[slug].
          const isVirtual = tile.id.startsWith("asset:") || tile.id.startsWith("location:");
          return (
            <div key={tile.id} className="mb-2 break-inside-avoid sm:mb-3">
              <TileCard
                tile={tile}
                href={isVirtual ? undefined : `/projects/${tile.slug}`}
                onOpenLightbox={isVirtual ? () => openOrphanLightbox(i) : undefined}
              />
            </div>
          );
        })}
      </div>

      <PhotoLightbox
        items={lightboxItems}
        activeIndex={photoIndex}
        isOpen={openTileIndex !== null && lightboxItems.length > 0}
        onClose={closeLightbox}
        onIndexChange={setPhotoIndex}
      />
    </>
  );
}

// ── TileCard ─────────────────────────────────────────────────────
function TileCard({
  tile,
  href,
  onOpenLightbox,
}: {
  tile: ProjectTile;
  href?: string;
  onOpenLightbox?: () => void;
}) {
  const hero = tile.hero;
  if (!hero) return null;

  // Natural aspect ratio from the hero's dimensions — keeps the Pinterest
  // "pieces fit together" look. But cap very tall portraits at 3:4 so one
  // monster photo doesn't dominate a column, and very wide panoramas at
  // 16:10 so we don't get a 3px-tall strip.
  let aspectRatio = "3 / 4";
  if (hero.width && hero.height) {
    const ratio = hero.width / hero.height;
    const clamped = Math.max(0.6, Math.min(ratio, 1.6)); // 0.6 ≈ 3:5, 1.6 ≈ 8:5
    aspectRatio = `${clamped} / 1`;
  }

  const content = (
    <>
      <ResilientImg
        src={hero.url}
        publicId={hero.publicId}
        alt={hero.alt ?? tile.title}
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
      {tile.photoCount > 1 && (
        <div className="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
          {tile.photoCount} photos
        </div>
      )}
      {tile.title ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2 sm:p-3">
          <h3 className="line-clamp-2 text-xs font-medium text-white sm:text-sm">
            {tile.title}
          </h3>
        </div>
      ) : null}
    </>
  );

  const baseClass =
    "group relative block w-full cursor-pointer overflow-hidden rounded-lg bg-gray-100 outline-none focus-visible:ring-2 focus-visible:ring-red focus-visible:ring-offset-2";

  // Real project → navigate to the project detail page.
  if (href) {
    return (
      <Link
        href={href}
        aria-label={`See ${tile.title}`}
        className={baseClass}
        style={{ aspectRatio }}
      >
        {content}
      </Link>
    );
  }

  // Orphan photo → open the lightbox inline.
  return (
    <button
      type="button"
      onClick={onOpenLightbox}
      aria-label={`Open ${tile.title || "photo"} full-screen`}
      className={`${baseClass} cursor-zoom-in`}
      style={{ aspectRatio }}
    >
      {content}
    </button>
  );
}

// ── ResilientImg: Cloudinary-transform fallback, then a real
// placeholder tile when the image can't be served at all. Three states:
//   1. original src (default)
//   2. Cloudinary f_auto,q_auto transform URL built from publicId
//   3. logo + alt-text placeholder (neither image could load)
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
  const [stage, setStage] = useState<"original" | "transform" | "placeholder">(
    "original",
  );

  const handleError = useCallback(() => {
    if (stage === "original") {
      const match = src.match(
        /res\.cloudinary\.com\/([^/]+)\/(image|video)\/upload\//,
      );
      if (match && publicId) {
        const cloud = match[1];
        const transformed = `https://res.cloudinary.com/${cloud}/image/upload/f_auto,q_auto/${publicId}.jpg`;
        setStage("transform");
        setCurrentSrc(transformed);
        return;
      }
      setStage("placeholder");
    } else if (stage === "transform") {
      setStage("placeholder");
    }
  }, [src, publicId, stage]);

  if (stage === "placeholder") {
    return (
      <div
        className={`${className ?? ""} flex items-center justify-center bg-gradient-to-br from-cream to-gray-warm`}
      >
        <div className="px-3 text-center">
          <div className="font-ui text-[10px] font-semibold uppercase tracking-wider text-gray-mid">
            Sublime Design NV
          </div>
          <div className="mt-1 line-clamp-2 text-[10px] text-gray-mid">
            {alt || "Photo unavailable"}
          </div>
        </div>
      </div>
    );
  }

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
