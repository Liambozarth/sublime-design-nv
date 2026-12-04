"use client";

import { useState } from "react";
import {
  Check,
  Instagram,
  Facebook,
  Youtube,
  Sparkles,
  Clock,
  Send,
  X,
  Star,
} from "lucide-react";

/**
 * MOCKUP v2 — not wired to the API. Non-functional preview of the
 * "Share to Social" panel for the Batch Publish flow.
 *
 * Changes from v1 (based on Brandon's redlines):
 *   1. Platforms default UNCHECKED (opt-in). Tyler explicitly turns
 *      on what he wants.
 *   2. Lead photo: big preview at top, scrollable thumbnail strip
 *      below. Defaults to the project cover. Tap any thumbnail to
 *      make it the lead — fluid swap.
 *   3. Pinterest board: auto-picked based on service, plus two
 *      one-tap alternates below the pick.
 *
 * Sprint 21.36.
 */

const SAMPLE_PHOTOS = [
  { id: "p1", label: "Kitchen wide — cover", color: "#5a6a4f" },
  { id: "p2", label: "Shelf close-up", color: "#8a6f52" },
  { id: "p3", label: "Mounting detail", color: "#4a5868" },
  { id: "p4", label: "Oak grain", color: "#7a5a3f" },
  { id: "p5", label: "Styled shot", color: "#6a4f5a" },
  { id: "p6", label: "Dusk lighting", color: "#4f5a6a" },
  { id: "p7", label: "Reveal bracket", color: "#a87b4f" },
  { id: "p8", label: "Full room", color: "#55685d" },
];

// Project in the mockup is "Floating Shelves — Summerlin"
const PROJECT_COVER_ID = "p1"; // default = project cover

// Pinterest: service-based auto-pick + 2 alternates
const PINTEREST_PICK = {
  auto: "Floating Shelves",
  alternates: ["Kitchen Carpentry", "Las Vegas Projects"],
};

function PlatformToggle({
  icon: Icon,
  label,
  connected,
  checked,
  onToggle,
}: {
  icon: React.ElementType;
  label: string;
  connected: boolean;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={connected ? onToggle : undefined}
      disabled={!connected}
      className={`flex items-center gap-3 rounded-sm border-2 px-3 py-2.5 text-left transition-all ${
        !connected
          ? "cursor-not-allowed border-gray-200 bg-gray-50 opacity-60"
          : checked
            ? "border-red bg-red/5"
            : "border-gray-300 bg-white hover:border-red"
      }`}
    >
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-full ${
          !connected
            ? "bg-gray-200 text-gray-400"
            : checked
              ? "bg-red text-white"
              : "bg-gray-100 text-charcoal"
        }`}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="flex-1">
        <p className="font-ui text-sm font-semibold text-charcoal">{label}</p>
        <p className="font-ui text-[11px] text-gray-mid">
          {connected
            ? checked
              ? "Will post"
              : "Tap to include"
            : "Not connected — set up in Settings"}
        </p>
      </div>
      {checked && connected ? <Check className="h-5 w-5 text-red" /> : null}
    </button>
  );
}

export default function BatchPublishSocialMockup() {
  // DECISION 1 — platforms default UNCHECKED (opt-in only).
  const [platforms, setPlatforms] = useState({
    instagram: false,
    facebook: false,
    pinterest: false,
    youtube: false,
  });

  // DECISION 2 — lead photo defaults to the project cover.
  const [hero, setHero] = useState(PROJECT_COVER_ID);
  const [carouselExtras, setCarouselExtras] = useState<string[]>([]);

  const [caption, setCaption] = useState(
    "Floating oak shelves we built for a Summerlin kitchen remodel. Solid brackets hidden behind the oak, clean reveal, tight fit to the wall. Finish is a satin clear over natural white oak.",
  );
  const [hashtags, setHashtags] = useState(
    "#FloatingShelves #CustomCarpentry #LasVegasHomes #KitchenRemodel #SublimeDesignNV",
  );

  // DECISION 3 — Pinterest auto-pick + alternates
  const [pinBoard, setPinBoard] = useState(PINTEREST_PICK.auto);

  const [schedule, setSchedule] = useState<"now" | "later">("now");

  function toggleExtra(id: string) {
    setCarouselExtras((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 9),
    );
  }

  const leadPhoto =
    SAMPLE_PHOTOS.find((p) => p.id === hero) ?? SAMPLE_PHOTOS[0];
  const anyPlatform = Object.values(platforms).some(Boolean);

  return (
    <main className="bg-cream pb-16 pt-6 md:pt-8">
      <div className="mx-auto max-w-4xl px-4 md:px-8">
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">⚠️ Mockup v2 — not wired up.</p>
          <p className="mt-1 text-xs">
            Updated with Brandon&apos;s decisions: platforms default OFF,
            lead photo starts as project cover with a fluid photo strip to
            swap, Pinterest auto-picks the board + shows 2 alternates.
            Review, redline again, then I build it for real.
          </p>
        </div>

        <h1 className="mt-6 text-2xl text-charcoal md:text-3xl">
          Batch Publish — Share to Social (preview)
        </h1>

        <div className="mt-4 rounded-xl border border-gray-200 bg-white p-3 text-xs text-gray-mid">
          <span className="font-semibold text-charcoal">Where this lives:</span>{" "}
          Bottom of the Batch Publish panel, under the existing title /
          description / service fields. Collapsed by default so Tyler sees it
          only when he scrolls down.
        </div>

        {/* ── The panel itself ────────────────────────────────── */}
        <section className="mt-6 overflow-hidden rounded-xl border-2 border-dashed border-navy bg-white shadow-sm">
          <header className="flex items-center gap-3 border-b border-gray-100 bg-gray-50 px-5 py-3">
            <Send className="h-4 w-4 text-navy" />
            <h2 className="font-ui text-sm font-semibold uppercase tracking-widest text-charcoal">
              Share to Social
            </h2>
            <span className="font-ui ml-auto rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-charcoal">
              Opt-in — nothing selected
            </span>
          </header>

          <div className="space-y-6 p-5 md:p-6">
            {/* ─── 1. Platform picker ─────────────────────────── */}
            <div>
              <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
                Where to Post
              </label>
              <p className="mt-1 font-ui text-[11px] text-gray-mid">
                Nothing posts unless you turn something on here.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <PlatformToggle
                  icon={Instagram}
                  label="Instagram"
                  connected={true}
                  checked={platforms.instagram}
                  onToggle={() =>
                    setPlatforms((p) => ({ ...p, instagram: !p.instagram }))
                  }
                />
                <PlatformToggle
                  icon={Facebook}
                  label="Facebook"
                  connected={true}
                  checked={platforms.facebook}
                  onToggle={() =>
                    setPlatforms((p) => ({ ...p, facebook: !p.facebook }))
                  }
                />
                <PlatformToggle
                  icon={() => <span className="font-bold">P</span>}
                  label="Pinterest"
                  connected={true}
                  checked={platforms.pinterest}
                  onToggle={() =>
                    setPlatforms((p) => ({ ...p, pinterest: !p.pinterest }))
                  }
                />
                <PlatformToggle
                  icon={Youtube}
                  label="YouTube Shorts"
                  connected={false}
                  checked={platforms.youtube}
                  onToggle={() =>
                    setPlatforms((p) => ({ ...p, youtube: !p.youtube }))
                  }
                />
              </div>
            </div>

            {/* Everything below only shows once at least one platform is on */}
            {anyPlatform ? (
              <>
                {/* ─── 2. Lead photo — big preview + fluid strip ─ */}
                <div>
                  <div className="flex items-center justify-between">
                    <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
                      Lead Photo
                    </label>
                    <p className="font-ui text-[11px] text-gray-mid">
                      Tap any thumbnail below to swap
                    </p>
                  </div>

                  {/* Big lead preview */}
                  <div className="mt-3 overflow-hidden rounded-sm border border-gray-200 shadow-sm">
                    <div
                      className="relative aspect-[4/3] w-full"
                      style={{ backgroundColor: leadPhoto.color }}
                    >
                      <span className="font-ui absolute left-3 top-3 flex items-center gap-1 rounded-full bg-red px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white">
                        <Star className="h-3 w-3 fill-white" /> Lead
                      </span>
                      {hero === PROJECT_COVER_ID ? (
                        <span className="font-ui absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-white">
                          Project cover (default)
                        </span>
                      ) : null}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3">
                        <p className="font-ui text-sm font-semibold text-white">
                          {leadPhoto.label}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Horizontal scrollable thumbnail strip */}
                  <div className="mt-3">
                    <div
                      className="flex gap-2 overflow-x-auto pb-2"
                      style={{
                        scrollSnapType: "x mandatory",
                      }}
                    >
                      {SAMPLE_PHOTOS.map((p) => {
                        const isLead = p.id === hero;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setHero(p.id)}
                            style={{ scrollSnapAlign: "start" }}
                            className={`relative flex-shrink-0 overflow-hidden rounded-sm border-2 transition-all ${
                              isLead
                                ? "border-red ring-2 ring-red/30"
                                : "border-gray-200 hover:border-red"
                            }`}
                            aria-label={`Use ${p.label} as lead photo`}
                          >
                            <div
                              className="h-20 w-28 sm:h-24 sm:w-32"
                              style={{ backgroundColor: p.color }}
                            />
                            {isLead ? (
                              <span className="font-ui absolute inset-x-0 bottom-0 bg-red/90 py-0.5 text-center text-[9px] font-bold uppercase tracking-widest text-white">
                                Lead
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* ─── 3. Carousel extras (IG/FB only) ─────────── */}
                {platforms.instagram || platforms.facebook ? (
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
                        Extra Photos for Carousel
                      </label>
                      <p className="font-ui text-[11px] text-gray-mid">
                        Shows after the lead. Up to 9 (IG limit).
                      </p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {SAMPLE_PHOTOS.filter((p) => p.id !== hero).map((p) => {
                        const on = carouselExtras.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => toggleExtra(p.id)}
                            className={`relative h-16 w-20 overflow-hidden rounded-sm border-2 ${
                              on ? "border-red" : "border-gray-200"
                            }`}
                            aria-label={`${on ? "Remove" : "Add"} ${p.label}`}
                          >
                            <div
                              className="h-full w-full"
                              style={{ backgroundColor: p.color }}
                            />
                            {on ? (
                              <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red text-white">
                                <Check className="h-2.5 w-2.5" />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-2 font-ui text-[11px] text-gray-mid">
                      {carouselExtras.length} of 9 selected
                    </p>
                  </div>
                ) : null}

                {/* ─── 4. Caption + Hashtags ─────────────────── */}
                <div>
                  <div className="flex items-center justify-between">
                    <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
                      Caption
                    </label>
                    <button
                      type="button"
                      className="font-ui inline-flex items-center gap-1 rounded-sm bg-navy px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      <Sparkles className="h-3 w-3" /> AI Write
                    </button>
                  </div>
                  <textarea
                    rows={5}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    className="mt-2 w-full rounded-sm border border-gray-300 px-3 py-2.5 text-sm text-charcoal focus:border-red focus:outline-none"
                  />
                  <p className="mt-1 font-ui text-[11px] text-gray-mid">
                    {caption.length} / 2200 characters (IG limit)
                  </p>
                </div>

                <div>
                  <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
                    Hashtags
                  </label>
                  <input
                    type="text"
                    value={hashtags}
                    onChange={(e) => setHashtags(e.target.value)}
                    className="mt-2 w-full rounded-sm border border-gray-300 px-3 py-2.5 text-sm text-charcoal focus:border-red focus:outline-none"
                  />
                  <p className="mt-1 font-ui text-[11px] text-gray-mid">
                    Appended after the caption on Instagram. 30 max.
                  </p>
                </div>

                {/* ─── 5. Pinterest board (only if Pin on) ──── */}
                {platforms.pinterest ? (
                  <div className="rounded-sm border border-amber-200 bg-amber-50 p-4">
                    <p className="font-ui text-xs uppercase tracking-widest text-amber-900">
                      Pinterest Board
                    </p>

                    {/* The auto-picked board */}
                    <button
                      type="button"
                      onClick={() => setPinBoard(PINTEREST_PICK.auto)}
                      className={`mt-2 flex w-full items-center justify-between rounded-sm border-2 px-3 py-2.5 text-left ${
                        pinBoard === PINTEREST_PICK.auto
                          ? "border-amber-600 bg-white"
                          : "border-amber-200 bg-white"
                      }`}
                    >
                      <div>
                        <p className="font-ui text-sm font-semibold text-charcoal">
                          {PINTEREST_PICK.auto}
                        </p>
                        <p className="font-ui text-[11px] text-amber-900">
                          Auto-picked from the project&apos;s service
                        </p>
                      </div>
                      {pinBoard === PINTEREST_PICK.auto ? (
                        <Check className="h-5 w-5 text-amber-700" />
                      ) : null}
                    </button>

                    {/* Alternate boards */}
                    <p className="mt-3 font-ui text-[11px] uppercase tracking-widest text-amber-900">
                      Or pick instead
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {PINTEREST_PICK.alternates.map((board) => (
                        <button
                          key={board}
                          type="button"
                          onClick={() => setPinBoard(board)}
                          className={`font-ui rounded-full border px-3 py-1 text-xs font-semibold ${
                            pinBoard === board
                              ? "border-amber-600 bg-amber-600 text-white"
                              : "border-amber-300 bg-white text-charcoal hover:border-amber-600"
                          }`}
                        >
                          {board}
                        </button>
                      ))}
                    </div>

                    <p className="mt-3 font-ui text-[11px] text-amber-900">
                      Pin links back to the project page. Alt text
                      auto-generated from the project title.
                    </p>
                  </div>
                ) : null}

                {/* ─── 6. When to post ───────────────────────── */}
                <div>
                  <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
                    When to Post
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSchedule("now")}
                      className={`font-ui inline-flex items-center gap-2 rounded-sm px-3 py-2 text-sm font-semibold ${
                        schedule === "now"
                          ? "bg-red text-white"
                          : "border border-gray-300 bg-white text-charcoal"
                      }`}
                    >
                      <Send className="h-4 w-4" /> Post Immediately
                    </button>
                    <button
                      type="button"
                      onClick={() => setSchedule("later")}
                      className={`font-ui inline-flex items-center gap-2 rounded-sm px-3 py-2 text-sm font-semibold ${
                        schedule === "later"
                          ? "bg-red text-white"
                          : "border border-gray-300 bg-white text-charcoal"
                      }`}
                    >
                      <Clock className="h-4 w-4" /> Schedule for Later
                    </button>
                  </div>
                  {schedule === "later" ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <input
                        type="datetime-local"
                        className="rounded-sm border border-gray-300 px-3 py-2 text-sm text-charcoal"
                      />
                      <p className="font-ui self-center text-[11px] text-gray-mid">
                        Pacific Time
                      </p>
                    </div>
                  ) : null}
                </div>

                {/* ─── 7. Review strip ───────────────────────── */}
                <div className="rounded-sm border border-gray-200 bg-gray-50 p-4">
                  <p className="font-ui text-xs uppercase tracking-widest text-charcoal">
                    Review
                  </p>
                  <ul className="mt-2 space-y-1 text-sm text-charcoal">
                    <li>
                      • Posting to:{" "}
                      <strong>
                        {Object.entries(platforms)
                          .filter(([, v]) => v)
                          .map(([k]) => k.charAt(0).toUpperCase() + k.slice(1))
                          .join(", ")}
                      </strong>
                    </li>
                    <li>
                      • Lead photo: <strong>{leadPhoto.label}</strong>
                    </li>
                    {platforms.instagram || platforms.facebook ? (
                      <li>
                        • Carousel extras:{" "}
                        <strong>{carouselExtras.length}</strong>
                      </li>
                    ) : null}
                    {platforms.pinterest ? (
                      <li>
                        • Pinterest board: <strong>{pinBoard}</strong>
                      </li>
                    ) : null}
                    <li>
                      • When:{" "}
                      <strong>
                        {schedule === "now"
                          ? "Immediately on publish"
                          : "Scheduled"}
                      </strong>
                    </li>
                  </ul>
                </div>
              </>
            ) : (
              <p className="rounded-sm border border-gray-200 bg-gray-50 p-4 text-center text-sm text-gray-mid">
                Flip on a platform above to set up the post.
              </p>
            )}

            {/* ─── Buttons ──────────────────────────────────── */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                disabled={!anyPlatform}
                className="font-ui inline-flex items-center gap-2 rounded-sm bg-red px-5 py-3 text-base font-semibold text-white disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                {anyPlatform
                  ? "Publish Project + Post to Social"
                  : "Publish Project"}
              </button>
              {anyPlatform ? (
                <button className="font-ui inline-flex items-center gap-2 rounded-sm border border-gray-300 bg-white px-5 py-3 text-sm font-semibold text-charcoal">
                  Publish Project Only (skip social)
                </button>
              ) : null}
              <button className="font-ui ml-auto inline-flex items-center gap-1 rounded-sm text-xs text-gray-mid hover:text-red">
                <X className="h-3.5 w-3.5" /> Hide this section
              </button>
            </div>
          </div>
        </section>

        {/* ── Remaining decisions ───────────────────────── */}
        <section className="mt-8 rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="font-ui text-xs uppercase tracking-widest text-charcoal">
            Still need Brandon&apos;s call on
          </h3>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-charcoal">
            <li>
              <strong>AI caption tone:</strong> short / punchy (Instagram-style),
              informative (Facebook-style), or generate a SEPARATE caption per
              platform?
            </li>
            <li>
              <strong>Post fails:</strong> auto-retry (3x then alert), queue it
              in the Social Queue for manual retry, or just tell Tyler and
              move on?
            </li>
          </ol>
        </section>

        {/* ── What's been locked in ─────────────────────── */}
        <section className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
          <h3 className="font-ui text-xs uppercase tracking-widest text-emerald-900">
            Locked in from this round
          </h3>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-charcoal">
            <li>
              Platforms default <strong>OFF</strong>. Tyler opts in each time.
            </li>
            <li>
              Lead photo defaults to the <strong>project cover</strong>. Big
              preview on top, horizontal scroll strip of all project photos
              below — one tap swaps the lead.
            </li>
            <li>
              Pinterest <strong>auto-picks the board from the project&apos;s
              service</strong>, plus two one-tap alternate boards Tyler can
              swap to.
            </li>
          </ol>
        </section>
      </div>
    </main>
  );
}
