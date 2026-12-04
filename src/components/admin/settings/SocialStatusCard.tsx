"use client";

import { useEffect, useState } from "react";
import { Check, X, ExternalLink } from "lucide-react";

type Status = {
  platform: string;
  label: string;
  connected: boolean;
  envReady: boolean;
  oauthConnected: boolean;
  accountName: string | null;
  hint: string | null;
  setupUrl: string;
};

/**
 * Live connection status for Instagram, Facebook, Pinterest, YouTube.
 * Replaces the old static "Manage →" list — Tyler can see at a glance
 * what's actually posting-ready vs what still needs setup.
 *
 * Sprint 21.36.
 */
export default function SocialStatusCard() {
  const [rows, setRows] = useState<Status[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/admin/social/status");
        const data = (await res.json()) as { platforms?: Status[]; error?: string };
        if (cancelled) return;
        if (!data.platforms) {
          setError(data.error || "No status returned");
          return;
        }
        setRows(data.platforms);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <div className="rounded-xl border border-gray-warm bg-white p-5">
        <p className="font-ui text-xs uppercase tracking-widest text-red">
          Connection Status
        </p>
        <p className="mt-2 text-sm text-red">{error}</p>
      </div>
    );
  }

  if (!rows) {
    return (
      <div className="rounded-xl border border-gray-warm bg-white p-5">
        <p className="font-ui text-xs uppercase tracking-widest text-charcoal">
          Connection Status
        </p>
        <p className="mt-2 text-sm text-gray-mid">Checking…</p>
      </div>
    );
  }

  const connectedCount = rows.filter((r) => r.connected).length;

  return (
    <div className="rounded-xl border border-gray-warm bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="font-ui text-xs uppercase tracking-widest text-charcoal">
          Connection Status
        </p>
        <span className="font-ui text-xs text-gray-mid">
          {connectedCount} of {rows.length} connected
        </span>
      </div>

      <ul className="mt-3 space-y-2">
        {rows.map((r) => (
          <li
            key={r.platform}
            className={`flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 ${
              r.connected
                ? "border-emerald-200 bg-emerald-50/50"
                : "border-gray-warm bg-white"
            }`}
          >
            <span
              className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full ${
                r.connected ? "bg-emerald-500 text-white" : "bg-gray-200 text-gray-500"
              }`}
              aria-hidden="true"
            >
              {r.connected ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <X className="h-3.5 w-3.5" />
              )}
            </span>
            <span className="font-ui flex-1 text-sm font-semibold text-charcoal">
              {r.label}
              {r.accountName ? (
                <span className="ml-2 font-normal text-gray-mid">
                  · {r.accountName}
                </span>
              ) : null}
            </span>
            {r.connected ? (
              <span className="font-ui rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-emerald-800">
                Connected
              </span>
            ) : (
              <a
                href={r.setupUrl}
                className="font-ui inline-flex items-center gap-1 rounded-sm bg-navy px-2.5 py-1 text-[11px] font-semibold uppercase tracking-widest text-white hover:bg-charcoal"
              >
                Set up <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </li>
        ))}
      </ul>

      {rows.some((r) => !r.connected && r.hint) ? (
        <details className="mt-4 text-xs text-gray-mid">
          <summary className="cursor-pointer font-ui font-semibold text-charcoal">
            What&apos;s needed
          </summary>
          <ul className="mt-2 space-y-1.5">
            {rows
              .filter((r) => !r.connected && r.hint)
              .map((r) => (
                <li key={r.platform}>
                  <span className="font-semibold text-charcoal">{r.label}:</span>{" "}
                  {r.hint}
                </li>
              ))}
          </ul>
          <p className="mt-3">
            Full setup walkthrough:{" "}
            <a
              href="https://github.com/Liambozarth/sublime-design-nv/blob/main/claude/SOCIAL-SETUP-TYLER.md"
              target="_blank"
              rel="noopener"
              className="text-navy underline"
            >
              SOCIAL-SETUP-TYLER.md ↗
            </a>
          </p>
        </details>
      ) : null}
    </div>
  );
}
