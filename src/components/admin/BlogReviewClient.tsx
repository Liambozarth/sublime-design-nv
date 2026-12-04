"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X, Edit3, Image as ImageIcon, Star } from "lucide-react";
import type { SeoAudit } from "@/lib/blog/seoScore";

type ReviewPost = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  serviceSlug: string | null;
  areaSlug: string | null;
  aiModel: string | null;
  aiPromptKey: string | null;
  aiGeneratedAt: string | null;
  heroUrl: string | null;
  heroAlt: string | null;
  assetCount: number;
  seo: SeoAudit;
};

export default function BlogReviewClient({ posts }: { posts: ReviewPost[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sort, setSort] = useState<"score" | "date">("date");

  const sorted = useMemo(() => {
    const copy = [...posts];
    if (sort === "score") {
      copy.sort((a, b) => b.seo.score - a.seo.score);
    } else {
      copy.sort((a, b) =>
        (b.aiGeneratedAt ?? "").localeCompare(a.aiGeneratedAt ?? ""),
      );
    }
    return copy;
  }, [posts, sort]);

  async function patch(id: string, status: "PUBLISHED" | "DRAFT" | "ARCHIVED") {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/blog/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  }

  if (posts.length === 0) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-8 text-center">
        <Check className="mx-auto h-10 w-10 text-emerald-500" />
        <h2 className="mt-3 text-xl font-semibold text-emerald-900">
          All caught up
        </h2>
        <p className="mt-1 text-sm text-emerald-800">
          Nothing pending. Head to{" "}
          <Link href="/admin/blog" className="underline">
            Blog
          </Link>{" "}
          to generate more drafts.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-end gap-2">
        <span className="font-ui text-xs text-gray-mid">Sort:</span>
        {(["date", "score"] as const).map((k) => (
          <button
            key={k}
            onClick={() => setSort(k)}
            className={`font-ui rounded-sm px-2.5 py-1 text-xs font-semibold ${
              sort === k
                ? "bg-charcoal text-white"
                : "border border-gray-300 bg-white text-charcoal"
            }`}
          >
            {k === "date" ? "Newest" : "SEO score"}
          </button>
        ))}
      </div>

      <div className="space-y-5">
        {sorted.map((p) => (
          <article
            key={p.id}
            className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
          >
            {/* Hero + body */}
            <div className="grid grid-cols-1 md:grid-cols-[180px_1fr]">
              <div className="aspect-[4/3] w-full bg-gray-50 md:aspect-auto">
                {p.heroUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={p.heroUrl}
                    alt={p.heroAlt ?? ""}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-gray-mid">
                    <ImageIcon className="h-6 w-6" />
                  </div>
                )}
              </div>
              <div className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-ui rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-amber-900">
                    Pending
                  </span>
                  {p.serviceSlug ? (
                    <span className="font-ui rounded-full bg-cream px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-charcoal">
                      {p.serviceSlug}
                    </span>
                  ) : null}
                  {p.areaSlug ? (
                    <span className="font-ui rounded-full border border-gray-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-gray-mid">
                      {p.areaSlug}
                    </span>
                  ) : null}
                  <SeoScoreChip score={p.seo.score} />
                </div>

                <h2 className="mt-3 text-lg font-semibold text-charcoal md:text-xl">
                  {p.title}
                </h2>
                {p.excerpt ? (
                  <p className="mt-2 text-sm leading-6 text-gray-mid">
                    {p.excerpt}
                  </p>
                ) : null}

                {/* SEO flag row */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {p.seo.flags.map((f, i) => (
                    <span
                      key={i}
                      className={`font-ui rounded-sm px-1.5 py-0.5 text-[10px] font-semibold ${
                        f.kind === "ok"
                          ? "bg-emerald-50 text-emerald-800"
                          : f.kind === "warn"
                            ? "bg-amber-50 text-amber-900"
                            : "bg-red/10 text-red"
                      }`}
                    >
                      {f.label}
                    </span>
                  ))}
                </div>

                <p className="mt-3 font-ui text-[11px] text-gray-mid">
                  {p.aiModel ?? "AI"} ·{" "}
                  {p.aiGeneratedAt
                    ? new Date(p.aiGeneratedAt).toLocaleString("en-US", {
                        timeZone: "America/Los_Angeles",
                        dateStyle: "medium",
                        timeStyle: "short",
                      }) + " PT"
                    : "—"}{" "}
                  · {p.assetCount} photo{p.assetCount === 1 ? "" : "s"}
                </p>
              </div>
            </div>

            {/* Action row */}
            <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 bg-gray-50 px-5 py-3">
              <button
                disabled={busyId === p.id}
                onClick={() => patch(p.id, "PUBLISHED")}
                className="font-ui inline-flex items-center gap-1 rounded-sm bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Check className="h-4 w-4" /> Approve & Publish
              </button>
              <Link
                href={`/admin/blog/${p.id}`}
                className="font-ui inline-flex items-center gap-1 rounded-sm border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-charcoal"
              >
                <Edit3 className="h-4 w-4" /> Edit first
              </Link>
              <Link
                href={`/blog/${p.slug}`}
                target="_blank"
                rel="noopener"
                className="font-ui inline-flex items-center gap-1 rounded-sm text-xs text-gray-mid hover:text-red"
              >
                Preview live URL ↗
              </Link>
              <button
                disabled={busyId === p.id}
                onClick={() => patch(p.id, "ARCHIVED")}
                className="font-ui ml-auto inline-flex items-center gap-1 rounded-sm border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-charcoal disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" /> Reject
              </button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function SeoScoreChip({ score }: { score: number }) {
  const color =
    score >= 4
      ? "bg-emerald-500 text-white"
      : score >= 3
        ? "bg-amber-400 text-amber-900"
        : "bg-red text-white";
  return (
    <span
      className={`font-ui inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${color}`}
    >
      <Star className="h-2.5 w-2.5 fill-current" /> SEO {score}/5
    </span>
  );
}
