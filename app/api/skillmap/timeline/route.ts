import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getSkillMapTimeline } from "@/lib/skillmap/timeline";

export async function GET() {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await getSkillMapTimeline(userId), { headers: { "Cache-Control": "private, no-store" } });
}
