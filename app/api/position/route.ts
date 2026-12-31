import { connection, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getGhostMoment } from "@/lib/ghost/getGhostMoment";

/** The board for one of the signed-in player's own flagged moves. */
export async function GET(request: Request) {
  await connection();
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const gameId = params.get("gameId") ?? "";
  const ply = params.get("ply") ?? "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(gameId) || !/^\d{1,3}$/.test(ply)) {
    return NextResponse.json({ error: "invalid position" }, { status: 400 });
  }
  const moment = await getGhostMoment(userId, gameId, Number(ply));
  if (!moment) return NextResponse.json({ error: "position not found" }, { status: 404 });
  return NextResponse.json({ fen: moment.fenBefore, playedUci: moment.playedUci, playerColor: moment.playerColor });
}
