"use client";

import { useRef, useState } from "react";
import { Star, X, Video } from "lucide-react";

/**
 * The public review-submission form. Mobile-first — single column,
 * fat tap targets, big photo picker.
 *
 * Sprint 21.34.
 */
export default function LeaveReviewForm({
  token,
  prefillServiceLabel,
}: {
  token: string;
  prefillServiceLabel: string | null;
}) {
  const [rating, setRating] = useState(5);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [email, setEmail] = useState("");
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [videos, setVideos] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  function onPhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    const next = [...photos, ...files].slice(0, 6);
    setPhotos(next);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function removePhoto(i: number) {
    setPhotos((prev) => prev.filter((_, idx) => idx !== i));
  }

  function onVideoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    const next = [...videos, ...files].slice(0, 2);
    setVideos(next);
    if (videoInputRef.current) videoInputRef.current.value = "";
  }

  function removeVideo(i: number) {
    setVideos((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const fd = new FormData();
    fd.append("token", token);
    fd.append("name", name);
    fd.append("location", location);
    fd.append("email", email);
    fd.append("rating", String(rating));
    fd.append("body", body);
    for (const p of photos) fd.append("photos", p);
    for (const v of videos) fd.append("videos", v);

    try {
      const res = await fetch("/api/review-submissions", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Submit failed (${res.status})`);
      }
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <p className="font-ui text-xs uppercase tracking-widest text-red">
          Received
        </p>
        <h2 className="mt-2 text-2xl text-charcoal">Thank you!</h2>
        <p className="mt-3 text-base text-gray-mid">
          Your review is in. We&apos;ll have a look and post it to the site
          shortly. If you also have a minute, a Google review goes a long way
          for a small Las Vegas business — we&apos;ll send that link too.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {/* Honeypot — invisible to real users */}
      <input
        type="text"
        name="hp"
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
      />

      {/* Rating stars */}
      <div>
        <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
          Your Rating
        </label>
        <div className="mt-2 flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} star${n === 1 ? "" : "s"}`}
              onClick={() => setRating(n)}
              className="p-1"
            >
              <Star
                className={`h-9 w-9 ${
                  n <= rating
                    ? "fill-[#F5A623] text-[#F5A623]"
                    : "fill-none text-gray-300"
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      {/* Name + City */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label
            htmlFor="rev-name"
            className="font-ui text-xs uppercase tracking-widest text-charcoal"
          >
            Your Name
          </label>
          <input
            id="rev-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sarah M."
            className="mt-2 w-full rounded-sm border border-gray-300 px-3 py-2.5 text-base text-charcoal focus:border-red focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="rev-city"
            className="font-ui text-xs uppercase tracking-widest text-charcoal"
          >
            Your City
          </label>
          <input
            id="rev-city"
            type="text"
            required
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Henderson, NV"
            className="mt-2 w-full rounded-sm border border-gray-300 px-3 py-2.5 text-base text-charcoal focus:border-red focus:outline-none"
          />
        </div>
      </div>

      {/* Email (optional, private) */}
      <div>
        <label
          htmlFor="rev-email"
          className="font-ui text-xs uppercase tracking-widest text-charcoal"
        >
          Email <span className="normal-case tracking-normal text-gray-mid">(private — never shown publicly)</span>
        </label>
        <input
          id="rev-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="mt-2 w-full rounded-sm border border-gray-300 px-3 py-2.5 text-base text-charcoal focus:border-red focus:outline-none"
        />
      </div>

      {/* Review body */}
      <div>
        <label
          htmlFor="rev-body"
          className="font-ui text-xs uppercase tracking-widest text-charcoal"
        >
          Your Review
          {prefillServiceLabel ? (
            <span className="ml-2 normal-case tracking-normal text-gray-mid">
              about your {prefillServiceLabel.toLowerCase()} project
            </span>
          ) : null}
        </label>
        <textarea
          id="rev-body"
          required
          rows={6}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="What did we build? How did the process go? What stood out?"
          className="mt-2 w-full rounded-sm border border-gray-300 px-3 py-2.5 text-base text-charcoal focus:border-red focus:outline-none"
        />
      </div>

      {/* Photos */}
      <div>
        <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
          Add Photos <span className="normal-case tracking-normal text-gray-mid">(up to 6)</span>
        </label>
        <div className="mt-2 flex flex-wrap gap-3">
          {photos.map((f, i) => (
            <div key={i} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={URL.createObjectURL(f)}
                alt={`Photo ${i + 1}`}
                className="h-24 w-24 rounded-sm object-cover shadow-sm"
              />
              <button
                type="button"
                onClick={() => removePhoto(i)}
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-charcoal text-white shadow"
                aria-label={`Remove photo ${i + 1}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {photos.length < 6 ? (
            <label className="flex h-24 w-24 cursor-pointer items-center justify-center rounded-sm border border-dashed border-gray-300 text-sm text-gray-mid transition-colors hover:border-red hover:text-red">
              + Add
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={onPhotoPick}
              />
            </label>
          ) : null}
        </div>
      </div>

      {/* Sprint 21.40 — video testimonial upload */}
      <div>
        <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
          Add a Video <span className="normal-case tracking-normal text-gray-mid">(optional — short clip is best)</span>
        </label>
        <p className="mt-1 font-ui text-xs text-gray-mid">
          Hold your phone up and talk for 15-30 seconds about the project. A
          video testimonial carries more weight than text.
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          {videos.map((v, i) => (
            <div key={i} className="relative">
              <video
                src={URL.createObjectURL(v)}
                className="h-28 w-40 rounded-sm bg-black object-cover shadow-sm"
                controls
                playsInline
                muted
              />
              <button
                type="button"
                onClick={() => removeVideo(i)}
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-charcoal text-white shadow"
                aria-label={`Remove video ${i + 1}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {videos.length < 2 ? (
            <label className="flex h-28 w-40 cursor-pointer flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-gray-300 text-sm text-gray-mid transition-colors hover:border-red hover:text-red">
              <Video className="h-5 w-5" />
              <span className="text-xs">+ Record / Upload</span>
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                capture="user"
                multiple
                className="hidden"
                onChange={onVideoPick}
              />
            </label>
          ) : null}
        </div>
      </div>

      {error ? (
        <p className="rounded-sm border border-red/30 bg-red/5 p-3 text-sm text-red">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="font-ui w-full rounded-sm bg-red px-6 py-3.5 text-base font-semibold text-white transition-colors hover:bg-red-dark disabled:opacity-50 md:w-auto"
      >
        {submitting ? "Submitting…" : "Submit Review"}
      </button>
    </form>
  );
}
