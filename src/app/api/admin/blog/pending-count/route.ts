import { NextResponse } from "next/server";
import { requireAdminApiSession, unauthorizedResponse } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  if (!(await requireAdminApiSession())) return unauthorizedResponse();
  const pendingCount = await db.blogPost
    .count({ where: { status: "PENDING_REVIEW" } })
    .catch(() => 0);
  return NextResponse.json({ pendingCount });
}
