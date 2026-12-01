"use client";

import { useEffect, useRef, useState } from "react";
import { videoPosterUrl } from "@/lib/cloudinaryPoster";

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
const FADE_MS = 700;

/**
 * Hero slideshow — poster + video, done the iOS-correct way.
 *
 * Why this is complicated and why we get it right:
 *   iOS Safari is aggressive about killing autoplay videos. The prior
 *   versions remounted a <video> per slide, which means a new decoder
 *   per slide change; iOS runs out of decoders, next slide goes black.
 *   They also used onError/onStalled to advance — so a single stall
 *   cascaded to a black hero and never recovered.
 *
 * Firm permanent fix (Sprint 21.32):
 *   1. Every slide ALWAYS renders its poster frame as an <img>. Poster
 *      is painted first, visible immediately, never removed.
 *   2. Only the ACTIVE slide — and only if it's a video — mounts a
 *      <video> element. Non-active videos are not in the DOM, so iOS
 *      never has more than one active decoder.
 *   3. The video layers on top of the poster via `opacity`. It starts
 *      at 0. onPlaying flips it to 1. If the video stalls, errors,
 *      pauses, or just never fires onPlaying, opacity stays 0 — the
 *      viewer keeps seeing the poster. No black state possible.
 *   4. Slide auto-advances on a timer (not on onEnded) so a failed
 *      clip does not freeze the slideshow.
 */

function posterFor(slide: Slide): string {
  if (slide.mediaType === "video") {
    return videoPosterUrl(slide.url, "so_auto,f_jpg,q_auto,w_1600");
  }
  return slide.url;
}

function VideoLayer({ slide }: { slide: Slide }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    // Explicit play; some iOS modes won't honor the autoplay attribute
    // until you call play() in response to React mounting the element.
    const p = v.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        // Autoplay blocked (low-power mode, Data Saver, etc). Poster
        // stays visible underneath — that's the whole design.
      });
    }
    return () => {
      try {
        v.pause();
      } catch {
        /* noop */
      }
    };
  }, [slide.id]);

  return (
    <video
      ref={videoRef}
      src={slide.url}
      poster={posterFor(slide)}
      className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
      style={{ opacity: playing ? 1 : 0 }}
      muted
      autoPlay
      loop
      playsInline
      preload="metadata"
      onPlaying={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      onError={() => setPlaying(false)}
      onStalled={() => setPlaying(false)}
      onWaiting={() => setPlaying(false)}
    />
  );
}

export default function HeroSlideshow({ slides }: HeroSlideshowProps) {
  const [current, setCurrent] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Timer-driven advance. Deliberately NOT advance on video error/stall —
  // that cascaded to a black hero. Poster covers any failure.
  useEffect(() => {
    if (slides.length <= 1) return;
    timerRef.current = setTimeout(() => {
      setCurrent((prev) => (prev + 1) % slides.length);
    }, SLIDE_DURATION);
    return () => clearTimeout(timerRef.current);
  }, [current, slides.length]);

  // Warm the next slide's poster so the crossfade has no blank frame.
  useEffect(() => {
    if (slides.length <= 1) return;
    const next = slides[(current + 1) % slides.length];
    const img = new window.Image();
    img.src = posterFor(next);
  }, [current, slides]);

  const activeSlide = slides[current];
  const isActiveVideo = activeSlide?.mediaType === "video";

  return (
    <div className="absolute inset-0 overflow-hidden bg-charcoal">
      {/* Poster stack: every slide rendered as a still, crossfaded
          by opacity. Posters are never torn down, so the active one
          is always already painted when the video layer tries to play. */}
      {slides.map((slide, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={slide.id}
          src={posterFor(slide)}
          alt={slide.alt ?? ""}
          className="absolute inset-0 h-full w-full object-cover transition-opacity"
          style={{
            opacity: i === current ? 1 : 0,
            transitionDuration: `${FADE_MS}ms`,
          }}
          loading={i === 0 ? "eager" : "lazy"}
          fetchPriority={i === 0 ? "high" : "auto"}
        />
      ))}

      {/* Video layer — ONE decoder at a time, keyed by slide so it
          remounts cleanly when we move to a new video slide. Non-video
          slides don't render a video element at all. */}
      {isActiveVideo && activeSlide ? (
        <VideoLayer key={activeSlide.id} slide={activeSlide} />
      ) : null}

      {/* Dot indicators */}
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
