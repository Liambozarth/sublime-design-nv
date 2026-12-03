"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Check } from "lucide-react";

type Service = { slug: string; label: string };
type Invite = {
  id: string;
  url: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  recipientLabel: string | null;
  recipientPhone: string | null;
  recipientEmail: string | null;
  reviewStatus: "PENDING" | "APPROVED" | "REJECTED" | null;
};

export default function ReviewInviteClient({
  services,
  recent,
}: {
  services: Service[];
  recent: Invite[];
}) {
  const router = useRouter();
  const [recipientLabel, setRecipientLabel] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [serviceSlug, setServiceSlug] = useState("");
  const [projectSlug, setProjectSlug] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onGenerate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/review-invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientLabel: recipientLabel.trim() || null,
          recipientPhone: recipientPhone.trim() || null,
          recipientEmail: recipientEmail.trim() || null,
          serviceSlug: serviceSlug || null,
          projectSlug: projectSlug.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        invite?: { url: string };
        error?: string;
      };
      if (!res.ok || !data.ok || !data.invite) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setGeneratedUrl(data.invite.url);
      setRecipientLabel("");
      setRecipientPhone("");
      setRecipientEmail("");
      setServiceSlug("");
      setProjectSlug("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function copy(text: string, tag: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(tag);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      /* ignore */
    }
  }

  function smsHref(phone: string, url: string) {
    const body = encodeURIComponent(
      `Thanks again for letting us build for you! Would love a quick review — it really helps. Takes 2 minutes: ${url}`,
    );
    return `sms:${phone.replace(/[^+\d]/g, "")}?&body=${body}`;
  }

  return (
    <>
      {generatedUrl ? (
        <div className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50 p-5">
          <p className="font-ui text-xs uppercase tracking-widest text-emerald-800">
            Invite Link Ready
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <code className="flex-1 break-all rounded-sm bg-white px-3 py-2 font-mono text-sm text-charcoal">
              {generatedUrl}
            </code>
            <button
              onClick={() => copy(generatedUrl, "new")}
              className="font-ui inline-flex items-center gap-1 rounded-sm bg-charcoal px-3 py-2 text-xs font-semibold text-white"
            >
              {copiedId === "new" ? (
                <>
                  <Check className="h-3.5 w-3.5" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Copy
                </>
              )}
            </button>
          </div>
          <p className="mt-2 text-sm text-emerald-800">
            Paste it into a text or email to the client. It&apos;s a one-time
            link and expires in 60 days.
          </p>
        </div>
      ) : null}

      {/* Form */}
      <form
        onSubmit={onGenerate}
        className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm md:p-6"
      >
        <div>
          <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
            Who&apos;s this for (your notes, not shown to them)
          </label>
          <input
            required
            value={recipientLabel}
            onChange={(e) => setRecipientLabel(e.target.value)}
            placeholder="e.g. John S. — Henderson barn door job"
            className="mt-2 w-full rounded-sm border border-gray-300 px-3 py-2.5 text-base text-charcoal focus:border-red focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
              Their Phone <span className="normal-case tracking-normal text-gray-mid">(for text link)</span>
            </label>
            <input
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              placeholder="702-555-5555"
              className="mt-2 w-full rounded-sm border border-gray-300 px-3 py-2.5 text-base text-charcoal focus:border-red focus:outline-none"
            />
          </div>
          <div>
            <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
              Their Email <span className="normal-case tracking-normal text-gray-mid">(optional)</span>
            </label>
            <input
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="jane@example.com"
              className="mt-2 w-full rounded-sm border border-gray-300 px-3 py-2.5 text-base text-charcoal focus:border-red focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
              Which Service <span className="normal-case tracking-normal text-gray-mid">(optional)</span>
            </label>
            <select
              value={serviceSlug}
              onChange={(e) => setServiceSlug(e.target.value)}
              className="mt-2 w-full rounded-sm border border-gray-300 bg-white px-3 py-2.5 text-base text-charcoal focus:border-red focus:outline-none"
            >
              <option value="">— none —</option>
              {services.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-ui text-xs uppercase tracking-widest text-charcoal">
              Project Slug <span className="normal-case tracking-normal text-gray-mid">(optional)</span>
            </label>
            <input
              value={projectSlug}
              onChange={(e) => setProjectSlug(e.target.value)}
              placeholder="e.g. henderson-closet-system"
              className="mt-2 w-full rounded-sm border border-gray-300 px-3 py-2.5 text-base text-charcoal focus:border-red focus:outline-none"
            />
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
          className="font-ui w-full rounded-sm bg-red px-6 py-3 text-base font-semibold text-white disabled:opacity-50 md:w-auto"
        >
          {submitting ? "Generating…" : "Generate Invite Link"}
        </button>
      </form>

      {/* Recent invites */}
      <section className="mt-10">
        <h2 className="text-xl text-charcoal">Recent invites</h2>
        {recent.length === 0 ? (
          <p className="mt-3 text-gray-mid">No invites yet.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {recent.map((i) => (
              <li
                key={i.id}
                className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`font-ui rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] ${
                      i.reviewStatus === "APPROVED"
                        ? "bg-emerald-500 text-white"
                        : i.reviewStatus === "PENDING"
                          ? "bg-red text-white"
                          : i.reviewStatus === "REJECTED"
                            ? "bg-gray-400 text-white"
                            : i.usedAt
                              ? "bg-charcoal text-white"
                              : "bg-gray-200 text-charcoal"
                    }`}
                  >
                    {i.reviewStatus ??
                      (i.usedAt ? "SUBMITTED" : "UNUSED")}
                  </span>
                  <span className="font-ui text-sm font-semibold text-charcoal">
                    {i.recipientLabel ?? "(no label)"}
                  </span>
                  <span className="font-ui text-xs text-gray-mid">
                    created{" "}
                    {new Date(i.createdAt).toLocaleDateString("en-US", {
                      timeZone: "America/Los_Angeles",
                    })}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <code className="flex-1 break-all rounded-sm bg-gray-50 px-3 py-1.5 font-mono text-xs text-charcoal">
                    {i.url}
                  </code>
                  <button
                    onClick={() => copy(i.url, i.id)}
                    className="font-ui inline-flex items-center gap-1 rounded-sm bg-charcoal px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {copiedId === i.id ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </>
                    )}
                  </button>
                  {i.recipientPhone ? (
                    <a
                      href={smsHref(i.recipientPhone, i.url)}
                      className="font-ui inline-flex items-center rounded-sm border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-charcoal"
                    >
                      Text it
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
