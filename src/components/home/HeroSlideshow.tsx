"use client";

import { useEffect, useRef, useState } from "react";

interface Slide {
  id: string;
  url: string;
  mediaType: string;
  alt?: string | null;
}

interface HeroSlideshowProps {
  slides: Slide[];
}

const SLIDE_DURATION = 8000;

/**
 * Hero slideshow with a poster always rendered behind the video so
 * mobile browsers that refuse to autoplay (iOS Safari cycling through
 * clips, low-power mode, etc) never show a black screen — the first
 * frame of the video is always visible.
 *
 * Sprint 21.13: fixed the "black screen after first video" bug by
 *   - Not calling videoRef.load() + .play() manually. React remounts
 *     the <video> on key change and uses autoPlay naturally.
 *   - Rendering a poster <img> underneath the <video> always.
 *   - Adding onError + onStalled handlers that advance the slide
 *     instead of sticking on a dead clip.
 *   - Expanded video extension list (m4v, mkv, hevc) in the poster
 *     URL builder so Cloudinary serves a real frame.
 */

function videoPosterUrl(videoUrl: string): string {
  return videoUrl
    .replace("/video/upload/", "/image/upload/f_auto,q_auto/")
    .replace(/\.(mp4|mov|webm|m4v|mkv|hevc)$/i, ".jpg");
}

export default function HeroSlideshow({ slides }: HeroSlideshowProps) {
  const [current, setCurrent] = useState(0);
  const [transitioning, setTransitioning] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const goToNext = () => {
    if (slides.length <= 1) return;
    setTransitioning(true);
    setTimeout(() => {
      setCurrent((prev) => (prev + 1) % slides.length);
      setTransitioning(false);
    }, 600);
  };

  // Auto-advance on a timer so the slideshow keeps moving even when a
  // video fails to play (onEnded never fires in that case).
  useEffect(() => {
    timerRef.current = setTimeout(goToNext, SLIDE_DURATION);
    return () => clearTimeout(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, slides.length]);

  const slide = slides[current];
  const isVideo = slide.mediaType === "video";
  const posterSrc = isVideo ? videoPosterUrl(slide.url) : null;

  return (
    <div className="absolute inset-0 overflow-hidden bg-charcoal">
      {/* Media layer */}
      <div
        className="absolute inset-0 transition-opacity duration-[600ms]"
        style={{ opacity: transitioning ? 0 : 1 }}
      >
        {isVideo ? (
          <>
            {/* Always-visible poster underneath. If the video fails to
                autoplay or loads too slowly, the viewer still sees the
                first frame — never a black screen. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={`poster-${slide.id}`}
              src={posterSrc ?? ""}
              alt={slide.alt ?? ""}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <video
              key={slide.id}
              src={slide.url}
              poster={posterSrc ?? undefined}
              className="absolute inset-0 h-full w-full object-cover"
              autoPlay
              muted
              loop={slides.length === 1}
              playsInline
              preload="metadata"
              onEnded={slides.length > 1 ? goToNext : undefined}
              onError={slides.length > 1 ? goToNext : undefined}
              onStalled={slides.length > 1 ? goToNext : undefined}
            />
          </>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={slide.id}
            src={slide.url}
            alt={slide.alt ?? "Sublime Design NV"}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
      </div>

      {/* Dot indicators — only show if 2+ slides */}
      {slides.length > 1 && (
        <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 gap-2">
          {slides.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrent(i)}
              className="h-2 w-2 rounded-full transition-all"
              style={{
                backgroundColor: i === current ? "#CC2027" : "rgba(255,255,255,0.5)",
                transform: i === current ? "scale(1.3)" : "scale(1)",
              }}
              aria-label={`Go to slide ${i + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
