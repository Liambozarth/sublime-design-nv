"use client";

import { AnimatePresence, motion, useDragControls } from "framer-motion";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import type { MutableRefObject, ReactNode, RefObject } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CloudinaryImage from "@/components/CloudinaryImage";
import { videoPosterUrl } from "@/lib/cloudinaryPoster";

export type PhotoLightboxItem = {
  id: string;
  publicId: string;
  kind: "IMAGE" | "VIDEO";
  secureUrl: string;
  width: number | null;
  height: number | null;
  alt: string | null;
  title: string | null;
  description: string | null;
  descriptionShort?: string | null;
  service?: string | null;
  area?: string | null;
};

type Props = {
  items: PhotoLightboxItem[];
  activeIndex: number;
  isOpen: boolean;
  onClose: () => void;
  onIndexChange: (index: number) => void;
  returnFocusRef?: RefObject<HTMLElement>;
  /** Query param name used when syncing the active photo to the URL. Defaults to "photo". */
  urlParam?: string;
};

/**
 * iOS-Photos-style lightbox: full-screen backdrop, pinch-zoom-pan on touch,
 * click/scroll-zoom on desktop, swipe-between-photos with momentum, native
 * video playback, keyboard navigation, focus trap, URL sync, scale-from-
 * thumbnail open animation.
 *
 * Sprint 18 Phase 4.
 */
export default function PhotoLightbox({
  items,
  activeIndex,
  isOpen,
  onClose,
  onIndexChange,
  returnFocusRef,
  urlParam = "photo",
}: Props) {
  const [isMobile, setIsMobile] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const dragControls = useDragControls();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeItem = items[activeIndex];
  const hasPrev = items.length > 1;
  const hasNext = items.length > 1;

  // ── Responsive detection ───────────────────────────────────────────────
  useEffect(() => {
    function onResize() {
      setIsMobile(window.innerWidth < 1024);
    }
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // ── Auto-hide controls after 2s of inactivity ──────────────────────────
  const resetControlsTimer = useCallback(() => {
    setControlsVisible(true);
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = setTimeout(() => setControlsVisible(false), 2200);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    resetControlsTimer();
    return () => {
      if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    };
  }, [isOpen, activeIndex, resetControlsTimer]);

  // ── Navigation ─────────────────────────────────────────────────────────
  const goPrev = useCallback(() => {
    if (items.length <= 1) return;
    const next = (activeIndex - 1 + items.length) % items.length;
    onIndexChange(next);
  }, [activeIndex, items.length, onIndexChange]);

  const goNext = useCallback(() => {
    if (items.length <= 1) return;
    const next = (activeIndex + 1) % items.length;
    onIndexChange(next);
  }, [activeIndex, items.length, onIndexChange]);

  // ── URL sync ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen || !activeItem) return;
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get(urlParam) !== activeItem.publicId) {
      url.searchParams.set(urlParam, activeItem.publicId);
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, [isOpen, activeItem, urlParam]);

  // Clear the url param on close.
  useEffect(() => {
    if (isOpen) return;
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.has(urlParam)) {
      url.searchParams.delete(urlParam);
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, [isOpen, urlParam]);

  // ── Keyboard shortcuts ─────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      } else if (event.key === "f" || event.key === "F") {
        if (typeof document !== "undefined") {
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          } else {
            document.body.requestFullscreen().catch(() => {});
          }
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, goPrev, goNext, onClose]);

  // Flag the body while the lightbox is open so the sticky mobile
  // "Get Quote" button (and anything else that wants to) can hide.
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (isOpen) {
      document.body.dataset.lightboxOpen = "1";
      return () => {
        delete document.body.dataset.lightboxOpen;
      };
    }
  }, [isOpen]);

  // ── Focus management ───────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    const prevActive = document.activeElement as HTMLElement | null;
    const returnRef = returnFocusRef;
    containerRef.current?.focus();
    return () => {
      const explicit = returnRef?.current;
      if (explicit) {
        explicit.focus();
      } else {
        prevActive?.focus?.();
      }
    };
  }, [isOpen, returnFocusRef]);

  // ── Pause video on item change ─────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    if (videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {
        // ignore
      }
    }
  }, [activeIndex, isOpen]);

  // ── Share ──────────────────────────────────────────────────────────────
  const onShare = useCallback(async () => {
    if (typeof window === "undefined" || !activeItem) return;
    const url = new URL(window.location.href);
    url.searchParams.set(urlParam, activeItem.publicId);
    const shareUrl = url.toString();
    const shareData: ShareData = {
      title: activeItem.title ?? "Photo",
      text: activeItem.alt ?? activeItem.title ?? "",
      url: shareUrl,
    };
    const nav = typeof navigator !== "undefined" ? navigator : null;
    if (nav?.share) {
      try {
        await nav.share(shareData);
        return;
      } catch {
        // user cancelled or share failed — fall through to clipboard
      }
    }
    try {
      await nav?.clipboard?.writeText(shareUrl);
    } catch {
      // last-resort: do nothing
    }
  }, [activeItem, urlParam]);

  // ── Derived display values ─────────────────────────────────────────────
  const overlayDescription = useMemo(() => {
    if (!activeItem) return null;
    const short = activeItem.descriptionShort?.trim();
    if (short) return short;
    const full = activeItem.description?.trim();
    if (!full) return null;
    return full.length > 160 ? `${full.slice(0, 157).trimEnd()}…` : full;
  }, [activeItem]);

  // Sprint 21.15: Preload neighbor images (±2) so swiping/tapping thumbs
  // feels instant. We build a Cloudinary-sized URL for each neighbor and
  // render hidden <img>/<link> elements the browser will fetch eagerly.
  const preloadUrls = useMemo(() => {
    if (!isOpen || items.length === 0) return [];
    const urls: string[] = [];
    const neighbors = [-2, -1, 1, 2];
    const targetW = isMobile ? 1200 : 1600;
    for (const offset of neighbors) {
      const idx = activeIndex + offset;
      if (idx < 0 || idx >= items.length) continue;
      const neighbor = items[idx];
      if (!neighbor || neighbor.kind !== "IMAGE") continue;
      if (neighbor.secureUrl.includes("/image/upload/")) {
        urls.push(
          neighbor.secureUrl.replace(
            "/image/upload/",
            `/image/upload/c_limit,w_${targetW},q_auto,f_auto/`,
          ),
        );
      }
    }
    return urls;
  }, [isOpen, items, activeIndex, isMobile]);

  // Low-res blurred placeholder for the active photo — appears instantly
  // while the full-res CloudinaryImage loads underneath.
  const placeholderUrl = useMemo(() => {
    if (!activeItem || activeItem.kind !== "IMAGE") return null;
    if (!activeItem.secureUrl.includes("/image/upload/")) return null;
    return activeItem.secureUrl.replace(
      "/image/upload/",
      "/image/upload/c_limit,w_80,q_auto,f_auto,e_blur:300/",
    );
  }, [activeItem]);

  if (!isOpen || !activeItem) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={containerRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.alt ?? activeItem.title ?? "Photo viewer"}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[70] outline-none"
          style={{
            background: "rgba(0,0,0,0.95)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
          }}
          onMouseMove={resetControlsTimer}
          onTouchStart={resetControlsTimer}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          {/* ── Swipe layer: horizontal drag between photos ──────── */}
          <motion.div
            className="absolute inset-0 flex items-center justify-center"
            drag={items.length > 1 ? "x" : false}
            dragControls={dragControls}
            dragElastic={0.2}
            dragConstraints={{ left: 0, right: 0 }}
            onDragEnd={(_, info) => {
              const threshold = window.innerWidth * 0.2;
              if (info.offset.x < -threshold) goNext();
              else if (info.offset.x > threshold) goPrev();
            }}
          >
            <MediaViewer
              key={activeItem.id}
              item={activeItem}
              videoRef={videoRef}
              isMobile={isMobile}
              placeholderUrl={placeholderUrl}
              onTapToggleControls={() => {
                setControlsVisible((v) => !v);
                resetControlsTimer();
              }}
            />
          </motion.div>

          {/* Sprint 21.15: hidden neighbor-image preloaders. These start
              downloading as soon as they're in the DOM, so swiping to
              the next / previous photo shows it instantly instead of
              waiting on a cold fetch. */}
          {preloadUrls.map((url) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={url}
              src={url}
              alt=""
              className="pointer-events-none absolute h-px w-px opacity-0"
              aria-hidden="true"
              decoding="async"
            />
          ))}

          {/* ── Top chrome ───────────────────────────────────────── */}
          <AnimatePresence>
            {controlsVisible && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between p-3 md:p-4"
              >
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close photo viewer"
                  className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-xl text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95"
                >
                  ×
                </button>
                <div className="pointer-events-auto rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                  {activeIndex + 1} / {items.length}
                </div>
                <button
                  type="button"
                  onClick={onShare}
                  aria-label="Share this photo"
                  className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-base text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95"
                  title="Share link"
                >
                  <ShareIcon />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Desktop prev/next chevrons ───────────────────────── */}
          {!isMobile && hasPrev && (
            <AnimatePresence>
              {controlsVisible && (
                <motion.button
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous photo"
                  className="absolute left-4 top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-2xl text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95"
                >
                  ‹
                </motion.button>
              )}
            </AnimatePresence>
          )}
          {!isMobile && hasNext && (
            <AnimatePresence>
              {controlsVisible && (
                <motion.button
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  type="button"
                  onClick={goNext}
                  aria-label="Next photo"
                  className="absolute right-4 top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-2xl text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95"
                >
                  ›
                </motion.button>
              )}
            </AnimatePresence>
          )}

          {/* ── Bottom caption overlay ───────────────────────────── */}
          <AnimatePresence>
            {controlsVisible && (activeItem.title || overlayDescription || activeItem.service || activeItem.area) && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.18 }}
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 to-transparent p-4 pb-6 pt-16 text-white md:p-6 md:pb-8"
                style={{ bottom: items.length > 1 ? "72px" : 0 }}
              >
                <div className="pointer-events-auto mx-auto max-w-4xl">
                  {(activeItem.service || activeItem.area) && (
                    <div className="mb-2 flex flex-wrap gap-2">
                      {activeItem.service && (
                        <span className="rounded-full bg-red/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider">
                          {activeItem.service}
                        </span>
                      )}
                      {activeItem.area && (
                        <span className="rounded-full bg-white/20 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider">
                          {activeItem.area}
                        </span>
                      )}
                    </div>
                  )}
                  {activeItem.title && (
                    <h2 className="text-lg font-semibold leading-tight md:text-xl">
                      {activeItem.title}
                    </h2>
                  )}
                  {overlayDescription && (
                    <p className="mt-1.5 text-sm text-white/85 md:text-base">
                      {overlayDescription}
                    </p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Bottom filmstrip (Sprint 21) ───────────────────────
              iOS-Photos-style faint thumbnail row pinned to the bottom.
              Only shows when there are 2+ items, auto-scrolls the active
              thumb into view, and tap jumps to that photo. Hidden while
              controls are hidden so a clean view is one tap away. */}
          <AnimatePresence>
            {controlsVisible && items.length > 1 && (
              <Filmstrip
                items={items}
                activeIndex={activeIndex}
                onSelect={(i) => onIndexChange(i)}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ── Filmstrip: faint thumbnail row at bottom of lightbox ─────────────
function Filmstrip({
  items,
  activeIndex,
  onSelect,
}: {
  items: PhotoLightboxItem[];
  activeIndex: number;
  onSelect: (index: number) => void;
}) {
  const stripRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll active thumb into view
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const thumb = strip.querySelector<HTMLButtonElement>(
      `[data-strip-index="${activeIndex}"]`,
    );
    if (thumb) {
      thumb.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  }, [activeIndex]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      transition={{ duration: 0.18 }}
      className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/70 to-transparent px-2 pb-2 pt-3"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        ref={stripRef}
        className="mx-auto flex max-w-5xl gap-1.5 overflow-x-auto px-1 scrollbar-none"
        style={{ scrollbarWidth: "none" }}
      >
        {items.map((it, i) => {
          const isActive = i === activeIndex;
          // Build a tiny thumbnail URL — for Cloudinary, insert transforms;
          // for a plain secureUrl, just let the browser scale it.
          const thumbUrl = it.secureUrl.includes("/image/upload/")
            ? it.secureUrl.replace(
                "/image/upload/",
                "/image/upload/c_fill,g_auto,w_120,h_80,q_auto,f_auto/",
              )
            : it.secureUrl.includes("/video/upload/")
              ? videoPosterUrl(
                  it.secureUrl,
                  "c_fill,g_auto,w_120,h_80,q_auto,f_auto",
                )
              : it.secureUrl;
          return (
            <button
              key={it.id}
              type="button"
              data-strip-index={i}
              onClick={() => onSelect(i)}
              aria-label={`Photo ${i + 1} of ${items.length}`}
              className={`relative h-12 w-16 flex-shrink-0 overflow-hidden rounded-sm transition-all focus:outline-none md:h-14 md:w-20 ${
                isActive
                  ? "opacity-100 ring-2 ring-white"
                  : "opacity-45 hover:opacity-80"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={thumbUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}

// ── MediaViewer: image (with zoom/pan) or video ─────────────────────────
function MediaViewer({
  item,
  videoRef,
  isMobile,
  placeholderUrl,
  onTapToggleControls,
}: {
  item: PhotoLightboxItem;
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  isMobile: boolean;
  placeholderUrl: string | null;
  onTapToggleControls: () => void;
}) {
  if (item.kind === "VIDEO") {
    // Poster: shared helper strips any leftover video-only transforms.
    const posterUrl = videoPosterUrl(item.secureUrl);
    return (
      <div className="flex max-h-[90vh] max-w-[95vw] items-center justify-center">
        <video
          ref={(el) => {
            videoRef.current = el;
          }}
          src={item.secureUrl}
          poster={posterUrl}
          controls
          playsInline
          preload="metadata"
          aria-label={item.alt ?? item.title ?? "Project video"}
          className="max-h-[90vh] max-w-full rounded-lg"
          onClick={(e) => {
            // Let the native controls handle play/pause; the chrome toggle
            // belongs to the surrounding tap zone, not the video surface.
            e.stopPropagation();
          }}
        />
      </div>
    );
  }

  // IMAGE
  // Sprint 21.15: smaller target width on mobile (was 1200 → 900),
  // and a tiny 80px blurred placeholder renders instantly underneath
  // the full-res image so the viewer always sees something during the
  // swap instead of a blank black square.
  const targetWidth = isMobile ? 900 : 1600;
  return (
    <TransformWrapper
      initialScale={1}
      minScale={1}
      maxScale={4}
      doubleClick={{ mode: "toggle", step: 1.5 }}
      wheel={{ step: 0.15 }}
      pinch={{ step: 5 }}
      panning={{ disabled: false, velocityDisabled: false }}
      centerOnInit
    >
      <TransformComponent
        wrapperClass="!h-full !w-full"
        contentClass="flex items-center justify-center"
        wrapperStyle={{ width: "100%", height: "100%" }}
      >
        <div
          className="relative flex max-h-[90vh] max-w-[95vw] items-center justify-center"
          onClick={(e) => {
            e.stopPropagation();
            onTapToggleControls();
          }}
        >
          {/* Blurred placeholder — shows instantly, fades out once real
              image is painted on top. */}
          {placeholderUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={placeholderUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 m-auto"
              style={{
                maxWidth: "95vw",
                maxHeight: "90vh",
                width: "auto",
                height: "auto",
                objectFit: "contain",
                filter: "blur(16px)",
                transform: "scale(1.04)",
              }}
            />
          ) : null}
          <CloudinaryImage
            src={item.publicId}
            alt={item.alt ?? item.title ?? ""}
            width={targetWidth}
            height={Math.round(targetWidth * ((item.height ?? 1200) / (item.width ?? 1600)))}
            sizes={isMobile ? "100vw" : "95vw"}
            style={{
              maxWidth: "95vw",
              maxHeight: "90vh",
              width: "auto",
              height: "auto",
              objectFit: "contain",
              userSelect: "none",
              pointerEvents: "auto",
              position: "relative",
            }}
          />
        </div>
      </TransformComponent>
    </TransformWrapper>
  );
}

function ShareIcon(): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}
