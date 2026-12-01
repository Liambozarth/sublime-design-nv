"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SitePhoto from "@/components/SitePhoto";
import { videoPosterUrl } from "@/lib/cloudinaryPoster";
import type { ProjectImageAsset } from "@/lib/portfolio.server";
import type { PhotoLightboxItem } from "@/components/photo/PhotoLightbox";

// Dynamically import so the ~60KB of framer-motion + react-zoom-pan-pinch
// only loads when the user actually opens a photo.
const PhotoLightbox = dynamic(() => import("@/components/photo/PhotoLightbox"), {
  ssr: false,
});

type Props = {
  images: ProjectImageAsset[];
  projectTitle: string;
  projectService?: string | null;
  projectArea?: string | null;
  /** Rendering mode: "single" | "pair" | "grid" — matches the server page's layout rules. */
  layout?: "single" | "pair" | "grid";
  /**
   * Which slice of images to render visually. Lightbox pool is always
   * the full `images` array — this just controls what the tile grid shows.
   *   "all"     — render every image
   *   "hero"    — render only images[0] big (for the hero surface)
   *   "rest"    — render images.slice(1) (for the gallery-below-hero surface)
   */
  renderMode?: "all" | "hero" | "rest";
};

function toLightboxItems(
  images: ProjectImageAsset[],
  projectTitle: string,
  service?: string | null,
  area?: string | null,
): PhotoLightboxItem[] {
  return images.map((asset, i) => ({
    id: `${asset.secureUrl}#${i}`,
    publicId: asset.publicId ?? asset.secureUrl,
    kind: asset.resourceType === "video" ? "VIDEO" : "IMAGE",
    secureUrl: asset.secureUrl,
    width: null,
    height: null,
    alt: asset.alt ?? projectTitle,
    title: asset.alt ?? projectTitle,
    description: asset.caption ?? null,
    descriptionShort: asset.caption ?? null,
    service: service ?? null,
    area: area ?? null,
  }));
}

function ThumbnailImage({
  asset,
  sizes,
}: {
  asset: ProjectImageAsset;
  sizes: string;
}) {
  if (asset.resourceType === "video") {
    const poster = videoPosterUrl(asset.secureUrl);
    return (
      <div className="relative h-full w-full">
        {/* Thumbnail image for the tile; the real <video> plays in the lightbox. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={poster}
          alt={asset.alt}
          className="h-full w-full object-cover"
          loading="lazy"
        />
        {/* Play-button overlay to signal "this is a video" */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/55 text-white shadow-md backdrop-blur-sm">
            <svg
              viewBox="0 0 24 24"
              width="22"
              height="22"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>
      </div>
    );
  }
  return (
    <SitePhoto
      publicId={asset.source === "cloudinary" ? asset.publicId : undefined}
      imageUrl={asset.imageUrl}
      alt={asset.alt}
      sizes={sizes}
      mode="gallery"
    />
  );
}

export default function ProjectPhotoGrid({
  images,
  projectTitle,
  projectService,
  projectArea,
  layout,
  renderMode = "all",
}: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const lightboxItems = useMemo(
    () => toLightboxItems(images, projectTitle, projectService, projectArea),
    [images, projectTitle, projectService, projectArea],
  );

  const openAt = useCallback((index: number, trigger: HTMLButtonElement | null) => {
    triggerRef.current = trigger;
    setActiveIndex(index);
    setIsOpen(true);
  }, []);

  // ── Deep-link via ?photo=<publicId> (opens the matching photo on load) ──
  // Only the "all" or "hero" instance handles the deep-link, so when both
  // ProjectPhotoGrid renderMode="hero" and renderMode="rest" live on the same
  // page, they don't both try to open the lightbox.
  useEffect(() => {
    if (renderMode === "rest") return;
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const requested = url.searchParams.get("photo");
    if (!requested) return;
    const idx = lightboxItems.findIndex((it) => it.publicId === requested);
    if (idx >= 0) {
      setActiveIndex(idx);
      setIsOpen(true);
    }
  }, [lightboxItems, renderMode]);

  if (!images.length) return null;

  // Hero: render only images[0]; lightbox opens on it (index 0) but still has
  // the full items array so user can swipe to the rest.
  if (renderMode === "hero") {
    const asset = images[0];
    const src =
      asset.resourceType === "video"
        ? videoPosterUrl(asset.secureUrl)
        : asset.secureUrl || asset.imageUrl || "";
    const isVideo = asset.resourceType === "video";
    return (
      <>
        {/* Sprint 21.32 — natural-size hero.
            No reserved aspect-ratio frame → no tan padding around
            portraits. Image defines its own shape; 85vh cap keeps it
            from eating the whole viewport. */}
        <button
          type="button"
          onClick={(e) => openAt(0, e.currentTarget)}
          aria-label={`Open ${asset.alt} in photo viewer`}
          className="group mx-auto block w-fit max-w-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-red focus-visible:ring-offset-2"
        >
          <div className="relative overflow-hidden rounded-xl border border-gray-200 shadow-sm transition-transform duration-500 group-hover:scale-[1.01]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={asset.alt}
              className="block max-h-[85vh] w-auto max-w-full"
            />
            {isVideo ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white shadow-md backdrop-blur-sm">
                  <svg
                    viewBox="0 0 24 24"
                    width="26"
                    height="26"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </div>
              </div>
            ) : null}
          </div>
        </button>
        <PhotoLightbox
          items={lightboxItems}
          activeIndex={activeIndex}
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          onIndexChange={setActiveIndex}
          returnFocusRef={triggerRef as React.RefObject<HTMLElement>}
        />
      </>
    );
  }

  // Rest: render images[1..]; clicking tile i opens lightbox at index i+1.
  if (renderMode === "rest") {
    const rest = images.slice(1);
    if (!rest.length) return null;
    return (
      <>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((asset, i) => (
            <figure key={asset.secureUrl + i}>
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-gray-200 bg-[#f6f1e8] shadow-sm">
                <TileButton
                  onOpen={(trigger) => openAt(i + 1, trigger)}
                  alt={asset.alt}
                >
                  <ThumbnailImage
                    asset={asset}
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  />
                </TileButton>
              </div>
              {i === 0 && asset.caption ? (
                <figcaption className="mt-3 rounded-xl border border-gray-200 bg-cream px-4 py-3 text-sm leading-6 text-charcoal/80">
                  {asset.caption}
                </figcaption>
              ) : null}
            </figure>
          ))}
        </div>
        <PhotoLightbox
          items={lightboxItems}
          activeIndex={activeIndex}
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          onIndexChange={setActiveIndex}
          returnFocusRef={triggerRef as React.RefObject<HTMLElement>}
        />
      </>
    );
  }

  const effectiveLayout: "single" | "pair" | "grid" =
    layout ??
    (images.length === 1 ? "single" : images.length <= 3 ? "pair" : "grid");

  return (
    <>
      {effectiveLayout === "single" ? (
        <figure>
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-gray-200 bg-[#f6f1e8] shadow-sm md:aspect-[3/2]">
            <TileButton onOpen={(trigger) => openAt(0, trigger)} alt={images[0].alt}>
              <ThumbnailImage asset={images[0]} sizes="100vw" />
            </TileButton>
          </div>
          {images[0].caption ? (
            <figcaption className="mt-3 text-sm leading-6 text-gray-mid">
              {images[0].caption}
            </figcaption>
          ) : null}
        </figure>
      ) : effectiveLayout === "pair" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <figure>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-gray-200 bg-[#f6f1e8] shadow-sm md:aspect-[5/4]">
              <TileButton onOpen={(trigger) => openAt(0, trigger)} alt={images[0].alt}>
                <ThumbnailImage
                  asset={images[0]}
                  sizes="(max-width: 768px) 100vw, 50vw"
                />
              </TileButton>
            </div>
            {images[0].caption ? (
              <figcaption className="mt-3 rounded-xl border border-gray-200 bg-cream px-4 py-3 text-sm leading-6 text-charcoal/80">
                {images[0].caption}
              </figcaption>
            ) : null}
          </figure>
          <div className="flex flex-col gap-4">
            {images.slice(1).map((asset, i) => (
              <figure key={asset.secureUrl + i}>
                <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-gray-200 bg-[#f6f1e8] shadow-sm">
                  <TileButton
                    onOpen={(trigger) => openAt(i + 1, trigger)}
                    alt={asset.alt}
                  >
                    <ThumbnailImage
                      asset={asset}
                      sizes="(max-width: 768px) 100vw, 50vw"
                    />
                  </TileButton>
                </div>
              </figure>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((asset, i) => (
            <figure key={asset.secureUrl + i}>
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-gray-200 bg-[#f6f1e8] shadow-sm">
                <TileButton onOpen={(trigger) => openAt(i, trigger)} alt={asset.alt}>
                  <ThumbnailImage
                    asset={asset}
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  />
                </TileButton>
              </div>
              {i === 0 && asset.caption ? (
                <figcaption className="mt-3 rounded-xl border border-gray-200 bg-cream px-4 py-3 text-sm leading-6 text-charcoal/80">
                  {asset.caption}
                </figcaption>
              ) : null}
            </figure>
          ))}
        </div>
      )}

      <PhotoLightbox
        items={lightboxItems}
        activeIndex={activeIndex}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onIndexChange={setActiveIndex}
        returnFocusRef={triggerRef as React.RefObject<HTMLElement>}
      />
    </>
  );
}

function TileButton({
  children,
  onOpen,
  alt,
}: {
  children: React.ReactNode;
  onOpen: (trigger: HTMLButtonElement | null) => void;
  alt: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => onOpen(e.currentTarget)}
      aria-label={`Open ${alt} in photo viewer`}
      className="group absolute inset-0 h-full w-full cursor-zoom-in overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-red focus-visible:ring-offset-2"
    >
      <div className="h-full w-full transition-transform duration-500 group-hover:scale-[1.02]">
        {children}
      </div>
    </button>
  );
}
