"use client";

import { useCallback, useEffect, useState } from "react";

type Status = {
  total: number;
  embedded: number;
  missing: number;
  publishedTotal: number;
  publishedEmbedded: number;
  publishedMissing: number;
} | null;

type BatchResult = {
  processed: number;
  skipped: number;
  failed: number;
  failures: { id: string; error: string }[];
  remaining: number;
} | null;

/**
 * Small admin card for running the pgvector embedding backfill.
 * Loops POST /api/admin/assets/backfill-embeddings until remaining = 0.
 *
 * Sprint 19 Phase 4.
 */
export default function EmbeddingsBackfillCard() {
  const [status, setStatus] = useState<Status>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [lastResult, setLastResult] = useState<BatchResult>(null);
  const [totalProcessed, setTotalProcessed] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/assets/backfill-embeddings", {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as { ok: boolean } & NonNullable<Status>;
      setStatus(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load status");
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const runBatch = useCallback(
    async (force: boolean): Promise<BatchResult> => {
      const url = `/api/admin/assets/backfill-embeddings?limit=25${force ? "&force=true" : ""}`;
      const res = await fetch(url, { method: "POST" });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
      }
      return (await res.json()) as BatchResult;
    },
    [],
  );

  const runLoop = useCallback(
    async (force: boolean) => {
      setIsRunning(true);
      setError(null);
      setTotalProcessed(0);
      try {
        let remaining = 1;
        let processedCount = 0;
        let safety = 50; // max 50 batches per click = 1250 photos
        while (remaining > 0 && safety > 0) {
          const result = await runBatch(force);
          if (!result) break;
          setLastResult(result);
          processedCount += result.processed;
          setTotalProcessed(processedCount);
          remaining = result.remaining;
          safety -= 1;
          if (result.processed === 0 && result.failed === 0) break;
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Backfill failed");
      } finally {
        setIsRunning(false);
        void loadStatus();
      }
    },
    [runBatch, loadStatus],
  );

  const pct =
    status && status.total > 0
      ? Math.round((status.embedded / status.total) * 100)
      : 0;

  return (
    <section className="rounded-lg border border-gray-warm bg-white p-6 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-charcoal">AI Semantic Search Index</h3>
          <p className="mt-1 font-ui text-sm text-gray-mid">
            Each approved photo gets an OpenAI embedding so customers can find it with
            natural-language search. New approvals index automatically — use this to
            backfill the catalog.
          </p>
        </div>
      </div>

      {status && (
        <div className="mt-4 space-y-3">
          <div className="rounded-xl border border-gray-200 bg-cream p-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-ui text-xs uppercase tracking-wider text-gray-mid">
                Overall
              </span>
              <span className="font-ui font-semibold text-charcoal">
                {status.embedded} / {status.total} indexed ({pct}%)
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200">
              <div
                className="h-full rounded-full bg-red transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-gray-mid">
              <span>Published photos: {status.publishedEmbedded} / {status.publishedTotal} indexed</span>
              <span>{status.publishedMissing} pending</span>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void runLoop(false)}
          disabled={isRunning || !status || status.missing === 0}
          className="font-ui rounded-sm bg-red px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {isRunning
            ? `Running... (${totalProcessed} indexed this session)`
            : status && status.missing === 0
              ? "All photos indexed"
              : `Index ${status?.missing ?? "..."} missing photos`}
        </button>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Re-embed EVERY asset? This calls OpenAI once per photo and costs a few cents.")) {
              void runLoop(true);
            }
          }}
          disabled={isRunning || !status || status.total === 0}
          className="font-ui rounded-sm border border-gray-200 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-mid transition hover:border-red hover:text-red disabled:opacity-50"
        >
          Re-index all
        </button>
      </div>

      {lastResult && (
        <div className="mt-3 text-xs text-gray-mid">
          Last batch: {lastResult.processed} processed, {lastResult.skipped} skipped,
          {" "}{lastResult.failed} failed. {lastResult.remaining} remaining.
          {lastResult.failures.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-red">Show {lastResult.failures.length} failures</summary>
              <ul className="mt-2 space-y-1">
                {lastResult.failures.map((f) => (
                  <li key={f.id} className="font-mono text-[10px] text-charcoal">
                    {f.id}: {f.error}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-sm border border-red/20 bg-red/5 p-2 text-xs text-red">
          {error}
        </div>
      )}
    </section>
  );
}
