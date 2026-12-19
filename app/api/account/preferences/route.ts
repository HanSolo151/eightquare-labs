import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth/session";
import { randomUUID } from "node:crypto";

export async function GET() {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { username: true, chessComUsername: true, historyProviders: true } });
  return NextResponse.json(user);
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  let userId = getSessionUserId(session);
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const historyProviders = body.historyProviders;
  if (historyProviders !== "lichess" && historyProviders !== "chesscom" && historyProviders !== "both") return NextResponse.json({ error: "invalid historyProviders" }, { status: 400 });
  const username = typeof body.username === "string" ? body.username.trim() : undefined;
  const chessComUsername = typeof body.chessComUsername === "string" ? body.chessComUsername.trim() : undefined;
  if (historyProviders !== "chesscom" && !username) return NextResponse.json({ error: "Lichess username is required" }, { status: 400 });
  if (historyProviders !== "lichess" && chessComUsername !== undefined && !chessComUsername) return NextResponse.json({ error: "Chess.com username is required" }, { status: 400 });
  if (chessComUsername) {
    const check = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(chessComUsername)}`, { cache: "no-store" });
    if (!check.ok) return NextResponse.json({ error: "Chess.com username was not found" }, { status: 400 });
  }
  if (!userId && historyProviders === "chesscom") {
    const user = await prisma.user.create({ data: { lichessId: null, username: chessComUsername!, chessComUsername, historyProviders } });
    userId = user.id;
  }
  if (!userId) return NextResponse.json({ error: "Sign in with Lichess to connect a Lichess username, or choose Chess.com only" }, { status: 401 });
  const updated = await prisma.user.update({ where: { id: userId }, data: { historyProviders, ...(username ? { username } : {}), ...(chessComUsername ? { chessComUsername } : {}), ...(historyProviders !== "lichess" ? { chessComBackfillComplete: false, chessComBackfillCursor: null } : {}) }, select: { username: true, chessComUsername: true, historyProviders: true } });
  return NextResponse.json(updated);
}
