import { NextResponse } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * POST /api/admin/client-reviews/[id]/moderate
 *   body: { action: "approve" | "reject" | "feature" | "unfeature",
 *           rejectionNote?: string }
 *
 * Sprint 21.34.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await requireAdminApiSession();
  if (!session) return unauthorizedResponse();

  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const action = (body.action ?? "").toString().trim();
  const rejectionNote =
    typeof body.rejectionNote === "string" ? body.rejectionNote.trim() : null;

  if (!["approve", "reject", "feature", "unfeature"].includes(action)) {
    return NextResponse.json({ ok: false, error: "Unknown action" }, { status: 400 });
  }

  const approverEmail = session.user?.email ?? null;

  if (action === "approve") {
    await db.clientReview.update({
      where: { id },
      data: {
        status: "APPROVED",
        approvedAt: new Date(),
        approvedByEmail: approverEmail,
        rejectionNote: null,
      },
    });
  } else if (action === "reject") {
    await db.clientReview.update({
      where: { id },
      data: {
        status: "REJECTED",
        rejectionNote,
      },
    });
  } else if (action === "feature") {
    await db.clientReview.update({
      where: { id },
      data: { featured: true },
    });
  } else {
    await db.clientReview.update({
      where: { id },
      data: { featured: false },
    });
  }

  return NextResponse.json({ ok: true });
}
