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
} from "lucide-react";

/**
 * MOCKUP — not wired to the API. Non-functional preview of the
 * "Share to Social" panel for the Batch Publish flow.
 *
 * Brandon reviews this, redlines it, then I wire it up for real.
 *
 * Sprint 21.36.
 */

const SAMPLE_PHOTOS = [
  { id: "p1", label: "Hero — kitchen floating shelves", color: "#5a6a4f" },
  { id: "p2", label: "Close-up of brackets", color: "#8a6f52" },
  { id: "p3", label: "Wide pullback shot", color: "#4a5868" },
  { id: "p4", label: "Detail: oak grain", color: "#7a5a3f" },
];

const SAMPLE_BOARDS = [
  "Floating Shelves",
  "Kitchen Carpentry",
  "Las Vegas Projects",
];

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
          {connected ? (checked ? "Will post" : "Tap to include") : "Not connected"}
        </p>
      </div>
      {checked && connected ? (
        <Check className="h-5 w-5 text-red" />
      ) : null}
    </button>
  );
}

export default function BatchPublishSocialMockup() {
  const [platforms, setPlatforms] = useState({
    instagram: true,
    facebook: true,
    pinterest: false,
    youtube: false,
  });
  const [hero, setHero] = useState("p1");
  const [heroExtras, setHeroExtras] = useState<string[]>(["p2"]);
  const [caption, setCaption] = useState(
    "Floating oak shelves we built for a Summerlin kitchen remodel. Solid brackets hidden behind the oak, clean reveal, tight fit to the wall. Finish is a satin clear over natural white oak.",
  );
  const [hashtags, setHashtags] = useState(
    "#FloatingShelves #CustomCarpentry #LasVegasHomes #KitchenRemodel #SublimeDesignNV",
  );
  const [pinBoard, setPinBoard] = useState(SAMPLE_BOARDS[0]);
  const [schedule, setSchedule] = useState<"now" | "later">("now");

  function toggleExtra(id: string) {
    setHeroExtras((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 9),
    );
  }

  return (
    <main className="bg-cream pb-16 pt-6 md:pt-8">
      <div className="mx-auto max-w-4xl px-4 md:px-8">
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">⚠️ Mockup — not wired up.</p>
          <p className="mt-1 text-xs">
            This is how the Share to Social panel will look inside Batch
            Publish. Nothing posts, nothing saves. Review, redline, then I
            build it for real.
          </p>
        </div>

        <h1 className="mt-6 text-2xl text-charcoal md:text-3xl">
          Batch Publish — Share to Social (preview)
        </h1>

        {/* Context: pretend this sits at the bottom of the normal
            Batch Publish form, below the project title / description. */}
        <div className="mt-4 rounded-xl border border-gray-200 bg-white p-3 text-xs text-gray-mid">
          <span className="font-semibold text-charcoal">Where this lives:</span>{" "}
          The bottom of the Batch Publish panel, under the existing title /
          description / service fields. Tyler scrolls down after reviewing
          the project and decides what (if anything) to share.
        </div>

        {/* ── The panel itself ────────────────────────────────── */}
        <section className="mt-6 overflow-hidden rounded-xl border-2 border-dashed border-navy bg-white shadow-sm">
          <header className="flex items-center gap-3 border-b border-gray-100 bg-gray-50 px-5 py-3">
            <Send className="h-4 w-4 text-navy" />
            <h2 className="font-ui text-sm font-semibold uppercase tracking-widest text-charcoal">
              Share to Social
            </h2>
            <span className="font-ui ml-auto rounded-full bg-navy/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-navy">
              Optional
            </span>
          </header>

          <div className="space-y-6 p-5 md:p-6">
            {/* Platform picker */}
            <div>
              <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
                Where to Post
              </label>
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
                  icon={() => (
                    <span className="font-bold">P</span>
                  )}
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

            {/* Hero photo picker */}
            <div>
              <div className="flex items-center justify-between">
                <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
                  Pick the Lead Photo
                </label>
                <p className="font-ui text-[11px] text-gray-mid">
                  First photo in the carousel / pin
                </p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {SAMPLE_PHOTOS.map((p) => {
                  const isHero = hero === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setHero(p.id)}
                      className={`relative overflow-hidden rounded-sm border-2 transition-all ${
                        isHero
                          ? "border-red ring-2 ring-red/30"
                          : "border-gray-200 hover:border-red"
                      }`}
                    >
                      <div
                        className="aspect-square w-full"
                        style={{ backgroundColor: p.color }}
                      />
                      <div className="border-t border-gray-100 bg-white px-2 py-1.5 text-left">
                        <p className="font-ui truncate text-[11px] font-semibold text-charcoal">
                          {p.label}
                        </p>
                      </div>
                      {isHero ? (
                        <span className="font-ui absolute left-1 top-1 rounded-full bg-red px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white">
                          Lead
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Extra photos for carousel */}
            {platforms.instagram || platforms.facebook ? (
              <div>
                <div className="flex items-center justify-between">
                  <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
                    Extra Photos for Carousel
                  </label>
                  <p className="font-ui text-[11px] text-gray-mid">
                    Up to 9, after the lead — IG limit
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SAMPLE_PHOTOS.filter((p) => p.id !== hero).map((p) => {
                    const on = heroExtras.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleExtra(p.id)}
                        className={`relative h-16 w-16 overflow-hidden rounded-sm border-2 ${
                          on ? "border-red" : "border-gray-200"
                        }`}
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
              </div>
            ) : null}

            {/* Caption */}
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

            {/* Hashtags */}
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

            {/* Pinterest board picker */}
            {platforms.pinterest ? (
              <div className="rounded-sm border border-amber-200 bg-amber-50 p-4">
                <p className="font-ui text-xs uppercase tracking-widest text-amber-900">
                  Pinterest Board
                </p>
                <select
                  value={pinBoard}
                  onChange={(e) => setPinBoard(e.target.value)}
                  className="mt-2 w-full rounded-sm border border-amber-300 bg-white px-3 py-2 text-sm text-charcoal"
                >
                  {SAMPLE_BOARDS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <p className="mt-2 font-ui text-[11px] text-amber-900">
                  Pin links back to the project page. Alt text auto-generated
                  from the project title.
                </p>
              </div>
            ) : null}

            {/* When to post */}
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

            {/* Summary strip */}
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
                      .join(", ") || "Nowhere"}
                  </strong>
                </li>
                <li>
                  • Lead photo:{" "}
                  <strong>
                    {SAMPLE_PHOTOS.find((p) => p.id === hero)?.label}
                  </strong>
                </li>
                <li>
                  • Carousel extras: <strong>{heroExtras.length}</strong>
                </li>
                <li>
                  • When: <strong>{schedule === "now" ? "Immediately on publish" : "Scheduled"}</strong>
                </li>
              </ul>
            </div>

            {/* Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button className="font-ui inline-flex items-center gap-2 rounded-sm bg-red px-5 py-3 text-base font-semibold text-white">
                <Send className="h-4 w-4" /> Publish Project + Post to Social
              </button>
              <button className="font-ui inline-flex items-center gap-2 rounded-sm border border-gray-300 bg-white px-5 py-3 text-sm font-semibold text-charcoal">
                Publish Project Only (skip social)
              </button>
              <button className="font-ui ml-auto inline-flex items-center gap-1 rounded-sm text-xs text-gray-mid hover:text-red">
                <X className="h-3.5 w-3.5" /> Hide this section
              </button>
            </div>
          </div>
        </section>

        {/* Notes */}
        <section className="mt-8 rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="font-ui text-xs uppercase tracking-widest text-charcoal">
            Decisions Brandon needs to make
          </h3>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-charcoal">
            <li>
              <strong>Default platform state:</strong> Should all connected
              platforms start CHECKED (opt-out) or UNCHECKED (opt-in)?
              Current mockup: Instagram + Facebook default on.
            </li>
            <li>
              <strong>Hero photo selection:</strong> Should the social hero
              default to the project cover photo? Or should Tyler always
              explicitly pick for social separately?
            </li>
            <li>
              <strong>Pinterest board:</strong> Default to a board based on
              service (Floating Shelves photos → Floating Shelves board), or
              let Tyler pick every time?
            </li>
            <li>
              <strong>AI caption tone:</strong> Short and punchy
              (Instagram-style) or informative (Facebook-style)? Or generate
              separate captions per platform?
            </li>
            <li>
              <strong>What happens if a post fails?</strong> Retry
              automatically, queue in Social Queue for manual retry, or just
              tell Tyler it failed and move on?
            </li>
          </ol>
        </section>
      </div>
    </main>
  );
}
