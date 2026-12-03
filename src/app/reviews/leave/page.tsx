import Link from "next/link";
import { findSubmittableInvite } from "@/lib/clientReviews.server";
import LeaveReviewForm from "@/components/reviews/LeaveReviewForm";
import { findService } from "@/content/services";

export const dynamic = "force-dynamic";

/**
 * /reviews/leave?t=<token>
 *
 * Invite-only: the token in the URL must match a valid ReviewInvite
 * that hasn't been used and hasn't expired. Anyone without a valid
 * token sees a polite "contact us for a link" message.
 *
 * Sprint 21.34.
 */
export default async function LeaveReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const sp = await searchParams;
  const token = (sp.t ?? "").trim();

  if (!token) {
    return <NoInviteNotice reason="missing" />;
  }

  const check = await findSubmittableInvite(token);
  if (!check.ok) {
    return <NoInviteNotice reason={check.reason} />;
  }

  const service = check.invite.serviceSlug
    ? findService(check.invite.serviceSlug)
    : null;

  return (
    <main className="bg-cream pb-24 pt-24">
      <section className="mx-auto max-w-2xl px-4 md:px-8">
        <p className="font-ui text-xs uppercase tracking-[0.18em] text-red">
          Leave a Review
        </p>
        <h1 className="mt-3 text-3xl text-charcoal md:text-4xl">
          Tell us how it went
        </h1>
        <p className="mt-3 text-base text-gray-mid">
          Thanks for taking a minute. Your words (and photos!) help other
          Las Vegas homeowners decide who to call.
          {service ? (
            <>
              {" "}
              This invite is linked to your {service.shortTitle.toLowerCase()}{" "}
              project.
            </>
          ) : null}
        </p>

        <div className="mt-8">
          <LeaveReviewForm
            token={token}
            prefillServiceLabel={service?.shortTitle ?? null}
          />
        </div>
      </section>
    </main>
  );
}

function NoInviteNotice({
  reason,
}: {
  reason: "missing" | "not_found" | "already_used" | "expired";
}) {
  const copy = {
    missing: {
      title: "This page needs an invite link",
      body: "Sublime Design NV reviews are invite-only. Please use the link we texted or emailed you.",
    },
    not_found: {
      title: "We couldn't find that invite",
      body: "The link looks incomplete. Please use the full link we sent — or text us and we'll resend it.",
    },
    already_used: {
      title: "This invite has already been used",
      body: "Thanks! Your review has already been received. If you meant to send another one, text us and we'll send a fresh link.",
    },
    expired: {
      title: "This invite has expired",
      body: "Invite links are good for 60 days. Text us and we'll send you a new one.",
    },
  }[reason];

  return (
    <main className="bg-cream pb-24 pt-24">
      <section className="mx-auto max-w-2xl px-4 md:px-8">
        <h1 className="text-3xl text-charcoal md:text-4xl">{copy.title}</h1>
        <p className="mt-4 text-base text-gray-mid">{copy.body}</p>
        <div className="mt-6 flex gap-3">
          <a
            href="tel:+17028479016"
            className="font-ui rounded-sm bg-red px-5 py-3 text-sm font-semibold text-white"
          >
            Text / Call Us
          </a>
          <Link
            href="/"
            className="font-ui rounded-sm border border-gray-300 px-5 py-3 text-sm font-semibold text-charcoal"
          >
            Back to Home
          </Link>
        </div>
      </section>
    </main>
  );
}
