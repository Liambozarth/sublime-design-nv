"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Save, Send, Archive, Trash2, Loader2, CheckCircle2 } from "lucide-react";
import { ACTIVE_SERVICES } from "@/content/services";
import { ACTIVE_AREAS } from "@/content/areas";

type Post = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  bodyMarkdown: string;
  status: "DRAFT" | "PENDING_REVIEW" | "PUBLISHED" | "ARCHIVED";
  publishedAt: string | null;
  serviceSlug: string | null;
  areaSlug: string | null;
  featuredAssetId: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  aiModel: string | null;
  aiTokensIn: number | null;
  aiTokensOut: number | null;
  aiGeneratedAt: string | null;
};

type AssetRow = {
  assetId: string;
  position: number;
  publicId: string;
  secureUrl: string;
  title: string | null;
  alt: string | null;
};

export default function BlogPostEditor({
  initialPost,
  assets,
}: {
  initialPost: Post;
  assets: AssetRow[];
}) {
  const router = useRouter();
  const [post, setPost] = useState<Post>(initialPost);
  const [saving, setSaving] = useState<null | "save" | "publish" | "unpublish" | "archive" | "delete">(null);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  function update<K extends keyof Post>(key: K, value: Post[K]) {
    setPost((prev) => ({ ...prev, [key]: value }));
  }

  async function patch(data: Partial<Post>, action: typeof saving) {
    setSaving(action);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/blog/${post.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = (await res.json()) as { ok: boolean; item?: Post; error?: string };
      if (!res.ok || !json.ok) {
        setMessage({ kind: "err", text: json.error || `HTTP ${res.status}` });
      } else {
        setMessage({ kind: "ok", text: "Saved." });
        if (json.item) {
          // Merge server-canonical fields
          setPost((prev) => ({
            ...prev,
            slug: json.item!.slug ?? prev.slug,
            status: json.item!.status ?? prev.status,
            publishedAt: json.item!.publishedAt ?? prev.publishedAt,
          }));
        }
        router.refresh();
      }
    } catch (err) {
      setMessage({ kind: "err", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setSaving(null);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete "${post.title}"? This cannot be undone.`)) return;
    setSaving("delete");
    try {
      const res = await fetch(`/api/admin/blog/${post.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setMessage({ kind: "err", text: json.error || `HTTP ${res.status}` });
        setSaving(null);
        return;
      }
      router.push("/admin/blog");
    } catch (err) {
      setMessage({ kind: "err", text: err instanceof Error ? err.message : String(err) });
      setSaving(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Main editor */}
      <div className="lg:col-span-2 space-y-5">
        <div className="rounded-lg border border-gray-200 bg-white p-5">
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-mid">
            Title
          </label>
          <input
            value={post.title}
            onChange={(e) => update("title", e.target.value)}
            className="w-full rounded border border-gray-300 px-3 py-2 text-lg font-semibold"
          />

          <label className="mb-1 mt-4 block text-xs font-medium uppercase tracking-wide text-gray-mid">
            Slug
          </label>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-mid">/blog/</span>
            <input
              value={post.slug}
              onChange={(e) => update("slug", e.target.value)}
              className="flex-1 rounded border border-gray-300 px-3 py-1.5 font-mono text-sm"
            />
          </div>

          <label className="mb-1 mt-4 block text-xs font-medium uppercase tracking-wide text-gray-mid">
            Excerpt
          </label>
          <textarea
            rows={2}
            value={post.excerpt ?? ""}
            onChange={(e) => update("excerpt", e.target.value || null)}
            placeholder="1-2 sentence summary — becomes the meta description if SEO description is blank."
            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
          />

          <label className="mb-1 mt-4 block text-xs font-medium uppercase tracking-wide text-gray-mid">
            Body (Markdown)
          </label>
          <textarea
            rows={24}
            value={post.bodyMarkdown}
            onChange={(e) => update("bodyMarkdown", e.target.value)}
            spellCheck
            className="w-full rounded border border-gray-300 px-3 py-2 font-mono text-sm leading-relaxed"
          />
          <p className="mt-2 text-xs text-gray-mid">
            Embed photos with{" "}
            <code className="rounded bg-cream px-1">![caption](publicId)</code> using one of the
            linked assets below.
          </p>
        </div>

        {/* SEO */}
        <div className="rounded-lg border border-gray-200 bg-white p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-mid">
            Search &amp; Social
          </h2>

          <label className="mb-1 mt-3 block text-xs font-medium uppercase tracking-wide text-gray-mid">
            SEO Title
          </label>
          <input
            value={post.seoTitle ?? ""}
            onChange={(e) => update("seoTitle", e.target.value || null)}
            placeholder={post.title}
            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
          />

          <label className="mb-1 mt-3 block text-xs font-medium uppercase tracking-wide text-gray-mid">
            SEO Description (140-160 chars)
          </label>
          <textarea
            rows={2}
            value={post.seoDescription ?? ""}
            onChange={(e) => update("seoDescription", e.target.value || null)}
            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
          />
          <div className="mt-1 text-xs text-gray-mid">
            {post.seoDescription?.length ?? 0} chars
          </div>
        </div>
      </div>

      {/* Sidebar */}
      <div className="space-y-5">
        {/* Status + actions */}
        <div className="rounded-lg border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wide text-gray-mid">
              Status
            </span>
            <StatusPill status={post.status} />
          </div>

          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() =>
                patch(
                  {
                    title: post.title,
                    slug: post.slug,
                    excerpt: post.excerpt,
                    bodyMarkdown: post.bodyMarkdown,
                    serviceSlug: post.serviceSlug,
                    areaSlug: post.areaSlug,
                    featuredAssetId: post.featuredAssetId,
                    seoTitle: post.seoTitle,
                    seoDescription: post.seoDescription,
                  },
                  "save",
                )
              }
              disabled={saving !== null}
              className="flex w-full items-center justify-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-charcoal hover:border-charcoal disabled:opacity-60"
            >
              {saving === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Draft
            </button>

            {post.status !== "PUBLISHED" ? (
              <button
                type="button"
                onClick={() => patch({ status: "PUBLISHED" }, "publish")}
                disabled={saving !== null}
                className="flex w-full items-center justify-center gap-2 rounded bg-red px-3 py-2 text-sm font-semibold text-white hover:bg-red-dark disabled:opacity-60"
              >
                {saving === "publish" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Publish
              </button>
            ) : (
              <button
                type="button"
                onClick={() => patch({ status: "DRAFT" }, "unpublish")}
                disabled={saving !== null}
                className="flex w-full items-center justify-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-charcoal hover:border-red hover:text-red disabled:opacity-60"
              >
                {saving === "unpublish" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Archive className="h-4 w-4" />
                )}
                Unpublish
              </button>
            )}

            <button
              type="button"
              onClick={() => patch({ status: "ARCHIVED" }, "archive")}
              disabled={saving !== null || post.status === "ARCHIVED"}
              className="flex w-full items-center justify-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-mid hover:border-gray-mid disabled:opacity-60"
            >
              <Archive className="h-4 w-4" />
              Archive
            </button>

            <button
              type="button"
              onClick={handleDelete}
              disabled={saving !== null}
              className="flex w-full items-center justify-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-red hover:border-red disabled:opacity-60"
            >
              {saving === "delete" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Delete
            </button>
          </div>

          {message ? (
            <div
              className={`mt-3 flex items-center gap-2 rounded px-3 py-2 text-sm ${
                message.kind === "ok"
                  ? "bg-green-50 text-green-800"
                  : "bg-red bg-opacity-10 text-red"
              }`}
            >
              {message.kind === "ok" ? <CheckCircle2 className="h-4 w-4" /> : null}
              {message.text}
            </div>
          ) : null}

          {post.publishedAt ? (
            <div className="mt-3 text-xs text-gray-mid">
              Published: {new Date(post.publishedAt).toLocaleString()}
            </div>
          ) : null}
        </div>

        {/* Tagging */}
        <div className="rounded-lg border border-gray-200 bg-white p-5">
          <h3 className="text-xs font-medium uppercase tracking-wide text-gray-mid">
            Service / Area
          </h3>

          <label className="mb-1 mt-3 block text-xs text-gray-mid">Service</label>
          <select
            value={post.serviceSlug ?? ""}
            onChange={(e) => update("serviceSlug", e.target.value || null)}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">— none —</option>
            {ACTIVE_SERVICES.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.shortTitle}
              </option>
            ))}
          </select>

          <label className="mb-1 mt-3 block text-xs text-gray-mid">Area</label>
          <select
            value={post.areaSlug ?? ""}
            onChange={(e) => update("areaSlug", e.target.value || null)}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">— none —</option>
            {ACTIVE_AREAS.map((a) => (
              <option key={a.slug} value={a.slug}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        {/* Linked assets */}
        <div className="rounded-lg border border-gray-200 bg-white p-5">
          <h3 className="text-xs font-medium uppercase tracking-wide text-gray-mid">
            Linked Photos ({assets.length})
          </h3>
          <p className="mt-1 text-xs text-gray-mid">
            Click the publicId to copy it into your markdown body.
          </p>
          <div className="mt-3 space-y-2">
            {assets.map((a) => (
              <div key={a.assetId} className="flex items-center gap-2">
                <div className="relative h-10 w-14 flex-shrink-0 overflow-hidden rounded bg-cream">
                  <Image src={a.secureUrl} alt={a.alt || ""} fill sizes="56px" className="object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs text-charcoal">{a.title || a.alt || "—"}</div>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(a.publicId)}
                    className="truncate font-mono text-[10px] text-gray-mid hover:text-red"
                    title="Click to copy publicId"
                  >
                    {a.publicId}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => update("featuredAssetId", a.assetId)}
                  className={`text-[10px] ${
                    post.featuredAssetId === a.assetId
                      ? "text-red"
                      : "text-gray-mid hover:text-red"
                  }`}
                  title="Make featured"
                >
                  {post.featuredAssetId === a.assetId ? "★ hero" : "set hero"}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* AI provenance */}
        {post.aiModel ? (
          <div className="rounded-lg border border-gray-200 bg-cream p-4 text-xs text-gray-mid">
            <div className="font-medium text-charcoal">AI Generation</div>
            <div className="mt-1">Model: {post.aiModel}</div>
            <div>
              Tokens: {post.aiTokensIn ?? 0} → {post.aiTokensOut ?? 0}
            </div>
            {post.aiGeneratedAt ? (
              <div>Generated: {new Date(post.aiGeneratedAt).toLocaleString()}</div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: Post["status"] }) {
  const styles: Record<Post["status"], string> = {
    DRAFT: "bg-yellow-100 text-yellow-800",
    PENDING_REVIEW: "bg-red text-white",
    PUBLISHED: "bg-green-100 text-green-800",
    ARCHIVED: "bg-gray-100 text-gray-600",
  };
  const labels: Record<Post["status"], string> = {
    DRAFT: "DRAFT",
    PENDING_REVIEW: "PENDING",
    PUBLISHED: "PUBLISHED",
    ARCHIVED: "ARCHIVED",
  };
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}
