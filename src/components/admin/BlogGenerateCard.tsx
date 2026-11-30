"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Loader2 } from "lucide-react";
import { ACTIVE_SERVICES } from "@/content/services";
import { ACTIVE_AREAS } from "@/content/areas";

type PromptKey = "service-area" | "service-roundup" | "area-portfolio" | "project-spotlight";

const PROMPT_LABELS: Record<PromptKey, string> = {
  "service-area": "Service × Area (e.g. Cabinets in Henderson)",
  "service-roundup": "Service Portfolio Roundup",
  "area-portfolio": "Area Portfolio",
  "project-spotlight": "Single Project Spotlight (needs projectId)",
};

type GenerateResponse = {
  ok: boolean;
  post?: { id: string; slug: string; title: string; status: string };
  stats?: {
    assetsUsed: number;
    candidatePool: number;
    tokensIn: number;
    tokensOut: number;
    model: string;
  };
  error?: string;
  detail?: string;
};

export default function BlogGenerateCard() {
  const router = useRouter();
  const [promptKey, setPromptKey] = useState<PromptKey>("service-area");
  const [serviceSlug, setServiceSlug] = useState<string>(ACTIVE_SERVICES[0]?.slug ?? "");
  const [areaSlug, setAreaSlug] = useState<string>("");
  const [projectId, setProjectId] = useState<string>("");
  const [maxAssets, setMaxAssets] = useState<number>(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GenerateResponse | null>(null);

  async function handleGenerate() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/admin/blog/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptKey,
          serviceSlug: serviceSlug || null,
          areaSlug: areaSlug || null,
          projectId: projectId || null,
          maxAssets,
        }),
      });
      const json = (await res.json()) as GenerateResponse;
      if (!res.ok || !json.ok) {
        setError(json.error || `HTTP ${res.status}`);
      } else {
        setResult(json);
        // Refresh the server-rendered list underneath
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-red" />
        <h2 className="text-lg font-semibold text-charcoal">Generate Draft from Photos</h2>
      </div>
      <p className="mt-1 text-sm text-gray-mid">
        Picks a cluster of published photos, writes a 500-900 word SEO article with GPT-4o, and
        saves it as a draft you can edit.
      </p>

      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-mid">
            Prompt style
          </label>
          <select
            value={promptKey}
            onChange={(e) => setPromptKey(e.target.value as PromptKey)}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            {Object.entries(PROMPT_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-mid">
            Max assets ({maxAssets})
          </label>
          <input
            type="range"
            min={3}
            max={15}
            value={maxAssets}
            onChange={(e) => setMaxAssets(Number(e.target.value))}
            className="w-full"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-mid">
            Service
          </label>
          <select
            value={serviceSlug}
            onChange={(e) => setServiceSlug(e.target.value)}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">— any service —</option>
            {ACTIVE_SERVICES.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.shortTitle}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-mid">
            Area
          </label>
          <select
            value={areaSlug}
            onChange={(e) => setAreaSlug(e.target.value)}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">— any area —</option>
            {ACTIVE_AREAS.map((a) => (
              <option key={a.slug} value={a.slug}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        {promptKey === "project-spotlight" ? (
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-mid">
              Project ID (required for project spotlight)
            </label>
            <input
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              placeholder="cmxyz..."
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 font-mono text-xs"
            />
          </div>
        ) : null}
      </div>

      <div className="mt-5 flex items-center gap-3">
        <button
          type="button"
          onClick={handleGenerate}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded bg-red px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-dark disabled:opacity-60"
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating… (30-60s)
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Generate Draft
            </>
          )}
        </button>
        {error ? <span className="text-sm text-red">{error}</span> : null}
      </div>

      {result?.ok && result.post ? (
        <div className="mt-4 rounded border border-green-200 bg-green-50 p-3 text-sm">
          <div className="font-medium text-green-900">
            Draft created: {result.post.title}
          </div>
          <div className="mt-1 flex items-center gap-4 text-xs text-green-800">
            <a href={`/admin/blog/${result.post.id}`} className="underline">
              Edit the draft →
            </a>
            {result.stats ? (
              <>
                <span>
                  {result.stats.assetsUsed}/{result.stats.candidatePool} assets used
                </span>
                <span>
                  {result.stats.tokensIn}→{result.stats.tokensOut} tokens ({result.stats.model})
                </span>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
