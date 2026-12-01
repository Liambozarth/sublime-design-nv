import { Star } from "lucide-react";
import { FEATURED_REVIEWS, getRelatedReviews } from "@/content/reviews";

/**
 * Social-proof band shown near the top of each service page.
 *   - Aggregate star rating pulled from FEATURED_REVIEWS
 *   - Three review cards: service-specific first, then featured fallback
 *     so no service page ever shows empty
 *
 * Conversion-critical, so stays above the fold on mobile without
 * being a wall of text.
 *
 * Sprint 21.31.
 */
export default function ServiceReviewBand({ serviceSlug }: { serviceSlug: string }) {
  // Prefer reviews tagged to this service; fall back to featured so the
  // band never shows up empty.
  const serviceReviews = getRelatedReviews({ serviceSlug, limit: 3 });
  const picks =
    serviceReviews.length >= 3
      ? serviceReviews
      : [
          ...serviceReviews,
          ...FEATURED_REVIEWS.filter(
            (r) => !serviceReviews.some((s) => s.slug === r.slug),
          ),
        ].slice(0, 3);

  if (picks.length === 0) return null;

  // Aggregate across ALL curated reviews (it's not just the three shown).
  const totalRatings = FEATURED_REVIEWS.length || picks.length;
  const avg =
    (FEATURED_REVIEWS.length > 0 ? FEATURED_REVIEWS : picks).reduce(
      (acc, r) => acc + r.rating,
      0,
    ) / totalRatings;
  const avgRounded = Math.round(avg * 10) / 10;

  return (
    <section
      aria-label="Client reviews"
      className="mx-auto mt-8 max-w-7xl px-4 md:px-8"
    >
      <div className="rounded-xl border border-gray-200 bg-cream p-5 md:p-7">
        {/* Header: star rating + trust line */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-1" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <Star
                key={i}
                className="h-5 w-5 fill-[#F5A623] text-[#F5A623]"
              />
            ))}
          </div>
          <p className="font-ui text-sm font-semibold text-charcoal">
            {avgRounded.toFixed(1)} / 5.0
          </p>
          <p className="font-ui text-sm text-gray-mid">
            Trusted by Las Vegas Valley homeowners
          </p>
        </div>

        {/* Review cards */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {picks.map((review) => (
            <figure
              key={review.slug}
              className="rounded-sm border border-gray-100 bg-white p-4"
            >
              <div className="flex items-center gap-0.5" aria-hidden="true">
                {Array.from({ length: review.rating }).map((_, i) => (
                  <Star
                    key={i}
                    className="h-3.5 w-3.5 fill-[#F5A623] text-[#F5A623]"
                  />
                ))}
              </div>
              <blockquote className="mt-2 text-sm leading-relaxed text-charcoal">
                &ldquo;{review.quote}&rdquo;
              </blockquote>
              <figcaption className="mt-3 font-ui text-xs text-gray-mid">
                <span className="font-semibold text-charcoal">
                  {review.name}
                </span>{" "}
                · {review.location}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
