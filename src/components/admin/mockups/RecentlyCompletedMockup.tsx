"use client";

/**
 * MOCKUP — non-functional preview of the "Recently Completed" strip
 * that will live under the hero on the public homepage.
 *
 * Signals an active business: visitors see 3-5 real recently published
 * projects as a horizontal scroll with publish dates. One tap jumps to
 * the project page.
 *
 * Sprint 21.40.
 */

const SAMPLE = [
  {
    id: "1",
    title: "White Oak Floating Shelves — Summerlin kitchen",
    service: "Floating Shelves",
    area: "Summerlin",
    color: "#8a6f52",
    daysAgo: 3,
  },
  {
    id: "2",
    title: "Board & Batten Powder Room — Henderson",
    service: "Feature Walls",
    area: "Henderson",
    color: "#5a6a4f",
    daysAgo: 6,
  },
  {
    id: "3",
    title: "Custom Barn Doors — Red Rock",
    service: "Barn Doors",
    area: "Red Rock",
    color: "#7a5a3f",
    daysAgo: 10,
  },
  {
    id: "4",
    title: "Primary Closet Buildout — Lake Las Vegas",
    service: "Custom Closets",
    area: "Lake Las Vegas",
    color: "#4a5868",
    daysAgo: 14,
  },
  {
    id: "5",
    title: "Faux Beam Ceiling — North Las Vegas",
    service: "Faux Beams",
    area: "North Las Vegas",
    color: "#6a4f5a",
    daysAgo: 18,
  },
];

export default function RecentlyCompletedMockup() {
  return (
    <main className="bg-cream pb-16 pt-6 md:pt-8">
      <div className="mx-auto max-w-5xl px-4 md:px-8">
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">⚠️ Mockup — not wired up.</p>
          <p className="mt-1 text-xs">
            Preview of the &ldquo;Recently Completed&rdquo; horizontal strip
            that will live on the public homepage.
          </p>
        </div>

        <h1 className="mt-6 text-2xl text-charcoal md:text-3xl">
          Recently Completed strip — preview
        </h1>

        {/* Where this lives */}
        <div className="mt-4 rounded-xl border border-gray-200 bg-white p-3 text-xs text-gray-mid">
          <span className="font-semibold text-charcoal">Where it lives:</span>{" "}
          Public homepage, directly under the hero section, above the category
          grid. Signals &ldquo;we&apos;re actively building&rdquo; before
          visitors scroll into the portfolio. Pulls the 5 most recently
          published projects automatically — zero admin work after setup.
        </div>

        {/* ── The strip itself ─────────────────────────────────── */}
        <section className="mt-8 border-2 border-dashed border-navy bg-white shadow-sm">
          <div className="border-b border-gray-100 bg-cream px-5 py-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="font-ui text-xs uppercase tracking-widest text-red">
                  Recently Completed
                </p>
                <h2 className="mt-1 text-xl text-charcoal md:text-2xl">
                  Fresh from the shop
                </h2>
              </div>
              <a
                href="#"
                className="font-ui hidden text-sm font-semibold text-red hover:underline sm:inline"
              >
                View all projects →
              </a>
            </div>
          </div>

          {/* Horizontal scroll strip */}
          <div
            className="flex gap-4 overflow-x-auto px-5 py-5"
            style={{ scrollSnapType: "x mandatory" }}
          >
            {SAMPLE.map((p) => (
              <a
                key={p.id}
                href="#"
                style={{ scrollSnapAlign: "start" }}
                className="group block flex-shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition hover:shadow-lg"
              >
                <div
                  className="relative aspect-[4/3] w-64"
                  style={{ backgroundColor: p.color }}
                >
                  <span className="font-ui absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white">
                    {p.daysAgo === 0 ? "Today" : `${p.daysAgo}d ago`}
                  </span>
                </div>
                <div className="p-3">
                  <p className="font-ui text-[10px] uppercase tracking-widest text-red">
                    {p.service}
                  </p>
                  <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-charcoal group-hover:text-red">
                    {p.title}
                  </h3>
                  <p className="mt-2 font-ui text-xs text-gray-mid">
                    {p.area}
                  </p>
                </div>
              </a>
            ))}
          </div>
        </section>

        {/* Decisions */}
        <section className="mt-8 rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="font-ui text-xs uppercase tracking-widest text-charcoal">
            Decisions I need from Brandon
          </h3>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-charcoal">
            <li>
              <strong>Section title:</strong> &ldquo;Recently Completed&rdquo;
              + &ldquo;Fresh from the shop&rdquo;? Or something else? (e.g.
              &ldquo;Just Built&rdquo;, &ldquo;New Work&rdquo;, &ldquo;Hot off
              the Bench&rdquo;)
            </li>
            <li>
              <strong>Date pill style:</strong> &ldquo;3d ago&rdquo; relative
              label (shown here) or an actual date (&ldquo;Dec 1&rdquo;)? The
              relative one feels more alive but ages weirdly if you don&apos;t
              publish for a while.
            </li>
            <li>
              <strong>How many cards:</strong> 5 (shown here), 6, or 8? Fewer
              feels intentional; more fills the strip on desktop.
            </li>
            <li>
              <strong>Cutoff:</strong> show the N most recent regardless of
              date, or only projects published in the last 90 days? If nothing
              recent, hide the strip entirely?
            </li>
            <li>
              <strong>Card tap behavior:</strong> go to the project page
              (shown), or open the first photo full-screen in a lightbox and
              then let them tap through to the project?
            </li>
          </ol>
        </section>
      </div>
    </main>
  );
}
