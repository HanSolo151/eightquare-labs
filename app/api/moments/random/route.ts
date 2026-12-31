import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { pickGnarlyMoment } from "@/lib/moments/momentShare";

export async function GET() {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const moment = await pickGnarlyMoment(userId);
  if (!moment) return NextResponse.json({ error: "no flagged moments yet" }, { status: 404 });
  return NextResponse.json(moment);
}
