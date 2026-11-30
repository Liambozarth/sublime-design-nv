"use client";

import dynamic from "next/dynamic";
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
 * Pinterest-style 2-up masonry of project hero images. Tapping a tile
 * opens a lightbox scoped to that project's photos only.
 *
 * Sprint 21.2.
 */
export default function CategoryProjectGrid({ tiles }: { tiles: ProjectTile[] }) {
  const [openTileIndex, setOpenTileIndex] = useState<number | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);

  const openTile = useCallback((tileIdx: number) => {
    setOpenTileIndex(tileIdx);
    setPhotoIndex(0);
  }, []);

  const closeTile = useCallback(() => {
    setOpenTileIndex(null);
  }, []);

  // Build lightbox items for the open tile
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
        {tiles.map((tile, i) => (
          <div key={tile.id} className="mb-2 break-inside-avoid sm:mb-3">
            <TileCard tile={tile} onOpen={() => openTile(i)} />
          </div>
        ))}
      </div>

      <PhotoLightbox
        items={lightboxItems}
        activeIndex={photoIndex}
        isOpen={openTileIndex !== null && lightboxItems.length > 0}
        onClose={closeTile}
        onIndexChange={setPhotoIndex}
      />
    </>
  );
}

// ── TileCard ─────────────────────────────────────────────────────
function TileCard({ tile, onOpen }: { tile: ProjectTile; onOpen: () => void }) {
  const hero = tile.hero;
  if (!hero) return null;

  // Keep tile height from the hero's intrinsic dimensions — makes the
  // Pinterest "pieces fit together like a puzzle" look work.
  const aspectRatio =
    hero.width && hero.height ? `${hero.width} / ${hero.height}` : "3 / 4";

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open ${tile.title} full-screen`}
      className="group relative block w-full cursor-zoom-in overflow-hidden rounded-lg bg-gray-100 outline-none focus-visible:ring-2 focus-visible:ring-red focus-visible:ring-offset-2"
      style={{ aspectRatio }}
    >
      <ResilientImg
        src={hero.url}
        publicId={hero.publicId}
        alt={hero.alt ?? tile.title}
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
      {/* Photo count chip (only for real projects with multiple photos) */}
      {tile.photoCount > 1 && (
        <div className="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
          {tile.photoCount} photos
        </div>
      )}
      {/* Title overlay on hover for desktop; always-visible on mobile */}
      {tile.title ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2 sm:p-3">
          <h3 className="line-clamp-2 text-xs font-medium text-white sm:text-sm">
            {tile.title}
          </h3>
        </div>
      ) : null}
    </button>
  );
}

// ── ResilientImg (same pattern as FilterableGallery) ────────────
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

