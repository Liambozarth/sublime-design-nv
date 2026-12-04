"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { buildQuoteHref } from "@/lib/publicLeadCtas";

/**
 * Mobile-only floating CTA. Stays stuck to the bottom of the viewport
 * so the Get Quote path is always one tap away — no scrolling back to
 * the hero. Hidden on:
 *   - /quote itself (would stack on top of the real form button)
 *   - /admin/*         (admin UI isn't for leads)
 *   - /dashboard/*     (same)
 *
 * Respects the iPhone bottom safe-area so it clears the home-bar.
 *
 * Sprint 21.31.
 */
export default function StickyQuoteButton() {
  const pathname = usePathname() ?? "";

  const hide =
    pathname.startsWith("/quote") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/dashboard");

  if (hide) return null;

  // Sprint 21.40 — smart autofill. Pull the service or area from the
  // URL so tapping the sticky CTA from a service page lands on the
  // quote form with that service already selected.
  const serviceMatch = pathname.match(/^\/services\/([^/?#]+)/);
  const areaMatch = pathname.match(/^\/areas\/([^/?#]+)/);

  const href = buildQuoteHref({
    sourceType: "sticky-mobile-cta",
    sourcePath: pathname,
    ctaLabel: "Get a Free Quote",
    serviceSlug: serviceMatch?.[1] ?? null,
    areaSlug: areaMatch?.[1] ?? null,
  });

  return (
    <>
      {/* Keep the fixed bar from burying the footer on mobile, and
          hide it entirely while a lightbox is open full-screen. */}
      <style>{`
        @media (max-width: 1023px) {
          body { padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 84px); }
          body[data-lightbox-open="1"] [data-sticky-quote-btn] { display: none; }
          body[data-lightbox-open="1"] { padding-bottom: 0; }
        }
      `}</style>
      <div
        data-sticky-quote-btn
        className="fixed inset-x-0 bottom-0 z-40 border-t border-black/5 bg-white/95 px-4 pt-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] backdrop-blur-sm lg:hidden"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)" }}
      >
        <Link
          href={href}
          className="font-ui flex w-full items-center justify-center rounded-sm bg-[#CC2027] px-4 py-3.5 text-base font-semibold text-white transition-colors hover:bg-[#A01820]"
        >
          GET A FREE QUOTE
        </Link>
      </div>
    </>
  );
}
