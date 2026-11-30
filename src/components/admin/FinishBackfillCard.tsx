"use client";

import { useCallback, useEffect, useState } from "react";
import { Palette, Loader2 } from "lucide-react";

type Status = {
  total: number;
  tagged: number;
  missing: number;
  publishedTotal: number;
  publishedTagged: number;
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
 * Admin card: one-click AI finish tagging for every published photo.
 * Loops POST /api/admin/assets/backfill-finishes until remaining = 0.
 *
 * Sprint 21.
 */
export default function FinishBackfillCard() {
  const [status, setStatus] = useState<Status>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [lastResult, setLastResult] = useState<BatchResult>(null);
  const [totalProcessed, setTotalProcessed] = useState(0);
  const [totalSkipped, setTotalSkipped] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/assets/backfill-finishes", {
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

  const runBatch = useCallback(async (force: boolean): Promise<BatchResult> => {
    const url = `/api/admin/assets/backfill-finishes?limit=20${force ? "&force=true" : ""}`;
    const res = await fetch(url, { method: "POST" });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
    }
    return (await res.json()) as BatchResult;
  }, []);

  const runLoop = useCallback(
    async (force: boolean) => {
      setIsRunning(true);
      setError(null);
      setTotalProcessed(0);
      setTotalSkipped(0);
      try {
        let remaining = 1;
        let processedCount = 0;
        let skippedCount = 0;
        let safety = 100; // max 100 batches per click = 2000 photos
        while (remaining > 0 && safety > 0) {
          const result = await runBatch(force);
          if (!result) break;
          setLastResult(result);
          processedCount += result.processed;
          skippedCount += result.skipped;
          setTotalProcessed(processedCount);
          setTotalSkipped(skippedCount);
          remaining = result.remaining;
          safety -= 1;
          // Guard against an infinite loop if a batch finds nothing to do.
          if (result.processed === 0 && result.failed === 0 && result.skipped === 0) break;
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
    status && status.publishedTotal > 0
      ? Math.round((status.publishedTagged / status.publishedTotal) * 100)
      : 0;

  return (
    <section className="rounded-lg border border-gray-warm bg-white p-6 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-red" />
            <h3 className="text-lg font-semibold text-charcoal">AI Finish Tagging</h3>
          </div>
          <p className="mt-1 font-ui text-sm text-gray-mid">
            One click tags every published photo with its finish (stain grade, paint grade,
            natural clear, matte, satin, gloss, or mixed) so clients can filter the gallery.
            Uses GPT-4o-mini vision — about $0.001 per photo.
          </p>
        </div>
      </div>

      {status && (
        <div className="mt-4 space-y-3">
          <div className="rounded-xl border border-gray-200 bg-cream p-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-ui text-xs uppercase tracking-wider text-gray-mid">
                Published photos
              </span>
              <span className="font-ui font-semibold text-charcoal">
                {status.publishedTagged} / {status.publishedTotal} tagged ({pct}%)
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200">
              <div
                className="h-full rounded-full bg-red transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-gray-mid">
              <span>All photos: {status.tagged} / {status.total} tagged</span>
              <span>{status.publishedMissing} pending</span>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void runLoop(false)}
          disabled={isRunning || !status || status.publishedMissing === 0}
          className="font-ui inline-flex items-center gap-2 rounded-sm bg-red px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {isRunning ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Running... ({totalProcessed} tagged, {totalSkipped} unclear)
            </>
          ) : status && status.publishedMissing === 0 ? (
            "All photos tagged"
          ) : (
            `Tag ${status?.publishedMissing ?? "..."} photos with AI`
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            if (
              window.confirm(
                "Re-tag EVERY photo? This runs the classifier again on photos that already have a finish, overwriting their current value. Costs ~$0.001 per photo.",
              )
            ) {
              void runLoop(true);
            }
          }}
          disabled={isRunning || !status || status.publishedTotal === 0}
          className="font-ui rounded-sm border border-gray-200 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-mid transition hover:border-red hover:text-red disabled:opacity-50"
        >
          Re-tag all
        </button>
      </div>

      {lastResult && (
        <div className="mt-3 text-xs text-gray-mid">
          Last batch: {lastResult.processed} tagged, {lastResult.skipped} unclear (left
          null), {lastResult.failed} failed. {lastResult.remaining} remaining.
          {lastResult.failures.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-red">
                Show {lastResult.failures.length} failures
              </summary>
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
