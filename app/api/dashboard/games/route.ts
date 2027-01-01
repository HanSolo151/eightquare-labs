import { connection, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getGamesData } from "@/lib/dashboard/getGamesData";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import type { Session } from "next-auth";

export async function GET(request: Request) {
  await connection();
  let session: Session | null;
  try {
    session = await auth();
  } catch (err) {
    console.error("Session read failed in /api/dashboard/games:", err);
    return NextResponse.json({ error: "session unavailable" }, { status: 500 });
  }

  const userId = getSessionUserId(session);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const rawPage = url.searchParams.get("page");
  const page = rawPage && /^\d+$/.test(rawPage) ? Number.parseInt(rawPage, 10) : 1;
  const includeMoves = url.searchParams.get("includeMoves") === "true";
  const source = await resolveSourceFilter(url.searchParams.get("source"));
  try {
    return NextResponse.json(await getGamesData(userId, page, undefined, includeMoves, source));
  } catch (err) {
    console.error("DB read failed in /api/dashboard/games:", err);
    return NextResponse.json({ error: "games data unavailable" }, { status: 500 });
  }
}
