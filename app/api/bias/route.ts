import { connection, NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getBiasData } from "@/lib/bias/getBiasData";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import type { Session } from "next-auth";

export async function GET(req: NextRequest) {
  await connection();
  let session: Session | null;
  try {
    session = await auth();
  } catch (err) {
    console.error("Session read failed in /api/bias:", err);
    return NextResponse.json({ error: "session unavailable" }, { status: 500 });
  }

  const userId = getSessionUserId(session);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const source = await resolveSourceFilter(req.nextUrl.searchParams.get("source"));
    return NextResponse.json(await getBiasData(userId, source));
  } catch (err) {
    console.error("Bias data read failed in /api/bias:", err);
    return NextResponse.json({ error: "bias data unavailable" }, { status: 500 });
  }
}
