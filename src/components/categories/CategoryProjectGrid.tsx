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
          natural aspect ratio and the two columns stay independently sized.
          2 cols on mobile (per Brandon's spec), 3 on wide desktop. */}
      <div
        className="columns-2 gap-2 sm:gap-3 lg:columns-3"
        style={{ columnFill: "balance" }}
      >
        {tiles.map((tile, i) => {
          const isOrphan = tile.id.startsWith("asset:");
          return (
            <div key={tile.id} className="mb-2 break-inside-avoid sm:mb-3">
              <TileCard
                tile={tile}
                href={isOrphan ? undefined : `/projects/${tile.slug}`}
                onOpenLightbox={isOrphan ? () => openOrphanLightbox(i) : undefined}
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
  // "pieces fit together" look.
  const aspectRatio =
    hero.width && hero.height ? `${hero.width} / ${hero.height}` : "3 / 4";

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

// ── ResilientImg (Cloudinary-transform fallback on load error) ────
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

  const handleError = useCallback(() => {
    if (failed) return;
    const match = src.match(/res\.cloudinary\.com\/([^/]+)\/(image|video)\/upload\//);
    if (match && publicId) {
      const cloud = match[1];
      const transformed = `https://res.cloudinary.com/${cloud}/image/upload/f_auto,q_auto/${publicId}.jpg`;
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
