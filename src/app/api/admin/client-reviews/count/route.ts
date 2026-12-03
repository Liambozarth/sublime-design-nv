import { NextResponse } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { getPendingReviewCount } from "@/lib/clientReviews.server";

export async function GET() {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();
  const pendingCount = await getPendingReviewCount();
  return NextResponse.json({ pendingCount });
}
