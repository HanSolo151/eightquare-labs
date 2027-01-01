import { connection, NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getOpeningsData } from "@/lib/openings/getOpeningsData";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";

export async function GET(req: NextRequest) {
  await connection();
  try {
    const userId = getSessionUserId(await auth());
    if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const source = await resolveSourceFilter(req.nextUrl.searchParams.get("source"));
    return NextResponse.json(await getOpeningsData(userId, undefined, source));
  } catch (error) {
    console.error("Opening data read failed:", error);
    return NextResponse.json({ error: "opening data unavailable" }, { status: 500 });
  }
}
