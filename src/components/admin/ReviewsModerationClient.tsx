"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Star, Check, X, Pin } from "lucide-react";

type Review = {
  id: string;
  name: string;
  location: string;
  email: string | null;
  rating: number;
  body: string;
  serviceSlug: string | null;
  projectSlug: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  featured: boolean;
  rejectionNote: string | null;
  createdAt: string;
  approvedAt: string | null;
  photos: Array<{ id: string; secureUrl: string; kind: "IMAGE" | "VIDEO"; width: number | null; height: number | null }>;
};

export default function ReviewsModerationClient({
  reviews,
}: {
  reviews: Review[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<"PENDING" | "APPROVED" | "REJECTED" | "ALL">("PENDING");

  const counts = useMemo(() => {
    const out = { PENDING: 0, APPROVED: 0, REJECTED: 0 };
    for (const r of reviews) out[r.status]++;
    return out;
  }, [reviews]);

  const filtered = useMemo(
    () => (filter === "ALL" ? reviews : reviews.filter((r) => r.status === filter)),
    [reviews, filter],
  );

  async function moderate(id: string, action: string, extra: Record<string, unknown> = {}) {
    setBusy(id);
    try {
      const res = await fetch(`/api/admin/client-reviews/${id}/moderate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  async function onReject(id: string) {
    const note = prompt("Reason for rejection (optional, admin-only):") ?? "";
    await moderate(id, "reject", { rejectionNote: note });
  }

  return (
    <>
      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["PENDING", `Pending (${counts.PENDING})`, "bg-red text-white"],
            ["APPROVED", `Approved (${counts.APPROVED})`, "bg-charcoal text-white"],
            ["REJECTED", `Rejected (${counts.REJECTED})`, "bg-gray-400 text-white"],
            ["ALL", "All", "bg-gray-200 text-charcoal"],
          ] as const
        ).map(([val, label, active]) => (
          <button
            key={val}
            onClick={() => setFilter(val)}
            className={`font-ui rounded-sm px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] ${
              filter === val ? active : "border border-gray-300 bg-white text-charcoal"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-5">
        {filtered.length === 0 ? (
          <p className="rounded-xl border border-gray-200 bg-white p-6 text-center text-gray-mid">
            Nothing here.
          </p>
        ) : null}

        {filtered.map((r) => (
          <article
            key={r.id}
            className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
          >
            <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 bg-gray-50 px-5 py-3">
              <span
                className={`font-ui rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] ${
                  r.status === "PENDING"
                    ? "bg-red text-white"
                    : r.status === "APPROVED"
                      ? "bg-emerald-500 text-white"
                      : "bg-gray-400 text-white"
                }`}
              >
                {r.status}
              </span>
              {r.featured ? (
                <span className="font-ui rounded-full bg-yellow-100 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-yellow-900">
                  Featured
                </span>
              ) : null}
              <span className="font-ui text-xs text-gray-mid">
                {new Date(r.createdAt).toLocaleString("en-US", {
                  timeZone: "America/Los_Angeles",
                  dateStyle: "medium",
                  timeStyle: "short",
                })}{" "}
                PT
              </span>
              {r.serviceSlug ? (
                <span className="font-ui text-xs text-gray-mid">
                  · {r.serviceSlug}
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-[1fr_auto]">
              <div>
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: r.rating }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-[#F5A623] text-[#F5A623]" />
                  ))}
                </div>
                <blockquote className="mt-3 text-base leading-relaxed text-charcoal">
                  &ldquo;{r.body}&rdquo;
                </blockquote>
                <p className="mt-3 font-ui text-sm">
                  <span className="font-semibold text-charcoal">{r.name}</span>
                  <span className="text-gray-mid"> · {r.location}</span>
                  {r.email ? (
                    <span className="text-gray-mid"> · {r.email}</span>
                  ) : null}
                </p>
                {r.photos.length > 0 ? (
                  <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {r.photos.map((p) =>
                      p.kind === "VIDEO" ? (
                        <video
                          key={p.id}
                          src={p.secureUrl}
                          className="aspect-square w-full rounded-sm bg-black object-cover"
                          controls
                          playsInline
                          muted
                          preload="metadata"
                        />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={p.id}
                          src={p.secureUrl}
                          alt=""
                          className="aspect-square w-full rounded-sm object-cover"
                          loading="lazy"
                        />
                      ),
                    )}
                  </div>
                ) : null}
                {r.rejectionNote ? (
                  <p className="mt-3 rounded-sm bg-gray-50 px-3 py-2 text-xs text-gray-mid">
                    Rejection note: {r.rejectionNote}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2 md:flex-col">
                {r.status !== "APPROVED" ? (
                  <button
                    disabled={busy === r.id}
                    onClick={() => moderate(r.id, "approve")}
                    className="font-ui inline-flex items-center justify-center gap-1 rounded-sm bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" /> Approve
                  </button>
                ) : null}
                {r.status !== "REJECTED" ? (
                  <button
                    disabled={busy === r.id}
                    onClick={() => onReject(r.id)}
                    className="font-ui inline-flex items-center justify-center gap-1 rounded-sm border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-charcoal disabled:opacity-50"
                  >
                    <X className="h-4 w-4" /> Reject
                  </button>
                ) : null}
                {r.status === "APPROVED" ? (
                  <button
                    disabled={busy === r.id}
                    onClick={() =>
                      moderate(r.id, r.featured ? "unfeature" : "feature")
                    }
                    className="font-ui inline-flex items-center justify-center gap-1 rounded-sm border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-charcoal disabled:opacity-50"
                  >
                    <Pin className="h-4 w-4" />{" "}
                    {r.featured ? "Unfeature" : "Feature"}
                  </button>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
