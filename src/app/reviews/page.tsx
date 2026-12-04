import { Star } from "lucide-react";
import Link from "next/link";
import { listApprovedReviews } from "@/lib/clientReviews.server";
import { findService } from "@/content/services";

export const dynamic = "force-dynamic";
export const revalidate = 300;

export const metadata = {
  title: "Client Reviews",
  description:
    "Real reviews from Las Vegas Valley homeowners about Sublime Design NV's finish carpentry work.",
};

export default async function ReviewsPage() {
  const reviews = await listApprovedReviews({ limit: 60 });

  const avg =
    reviews.length > 0
      ? Math.round(
          (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length) * 10,
        ) / 10
      : 0;

  return (
    <main className="bg-cream pb-24 pt-24">
      <section className="mx-auto max-w-7xl px-4 md:px-8">
        <h1 className="text-3xl text-charcoal md:text-4xl">What clients say</h1>
        {reviews.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-0.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <Star
                  key={i}
                  className="h-5 w-5 fill-[#F5A623] text-[#F5A623]"
                />
              ))}
            </div>
            <p className="font-ui text-sm font-semibold text-charcoal">
              {avg.toFixed(1)} / 5.0
            </p>
            <p className="font-ui text-sm text-gray-mid">
              {reviews.length} client review{reviews.length === 1 ? "" : "s"}
            </p>
          </div>
        ) : null}

        {reviews.length === 0 ? (
          <p className="mt-6 max-w-2xl text-base text-gray-mid">
            We&apos;re still gathering reviews on this site. In the meantime,
            head to our <Link href="/projects" className="text-red underline">project gallery</Link> or <Link href="/quote" className="text-red underline">start a quote</Link>.
          </p>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {reviews.map((r) => {
              const service = r.serviceSlug ? findService(r.serviceSlug) : null;
              return (
                <article
                  key={r.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
                >
                  {r.photos.length > 0 ? (
                    <div className="grid grid-cols-3 gap-1 border-b border-gray-100 bg-gray-50 p-1">
                      {r.photos.slice(0, 3).map((p) =>
                        p.kind === "VIDEO" ? (
                          <video
                            key={p.id}
                            src={p.secureUrl}
                            className="aspect-square w-full bg-black object-cover"
                            controls
                            playsInline
                            muted
                            preload="metadata"
                          />
                        ) : (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            key={p.id}
                            src={p.secureUrl}
                            alt=""
                            className="aspect-square w-full object-cover"
                            loading="lazy"
                          />
                        ),
                      )}
                    </div>
                  ) : null}
                  <div className="flex-1 p-5">
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: r.rating }).map((_, i) => (
                        <Star
                          key={i}
                          className="h-4 w-4 fill-[#F5A623] text-[#F5A623]"
                        />
                      ))}
                    </div>
                    <blockquote className="mt-3 text-sm leading-relaxed text-charcoal">
                      &ldquo;{r.body}&rdquo;
                    </blockquote>
                    <p className="mt-4 font-ui text-xs text-gray-mid">
                      <span className="font-semibold text-charcoal">
                        {r.name}
                      </span>{" "}
                      · {r.location}
                      {service ? ` · ${service.shortTitle}` : null}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
