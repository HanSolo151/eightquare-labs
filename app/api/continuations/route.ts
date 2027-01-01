import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

const MAX_PLY = 600;

function isValidGameId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 128;
}

function isValidPly(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value < MAX_PLY;
}

function isValidLines(value: unknown): boolean {
  return Array.isArray(value) && value.length >= 1 && value.length <= 2 && value.every((line) =>
    line !== null && typeof line === "object" && !Array.isArray(line)
    && typeof (line as { id?: unknown }).id === "string"
    && Array.isArray((line as { moves?: unknown }).moves),
  );
}

export async function GET(request: NextRequest) {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const gameId = request.nextUrl.searchParams.get("gameId");
  const plyParam = request.nextUrl.searchParams.get("ply");
  const ply = plyParam !== null && /^\d+$/.test(plyParam) ? Number.parseInt(plyParam, 10) : NaN;
  if (!isValidGameId(gameId) || !isValidPly(ply)) {
    return NextResponse.json({ error: "valid gameId and ply are required" }, { status: 400 });
  }

  const row = await prisma.gameContinuation.findUnique({
    where: { userId_gameId_ply: { userId, gameId, ply } },
  });
  if (!row) return NextResponse.json({ continuation: null });
  return NextResponse.json({
    continuation: {
      gameId: row.gameId,
      ply: row.ply,
      startingFen: row.startingFen,
      userRating: row.userRating,
      lines: row.lines,
      generatedAt: row.updatedAt.getTime(),
    },
  });
}

export async function PUT(request: NextRequest) {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null) as {
    gameId?: unknown;
    ply?: unknown;
    startingFen?: unknown;
    userRating?: unknown;
    lines?: unknown;
  } | null;
  if (
    !isValidGameId(body?.gameId) ||
    !isValidPly(body?.ply) ||
    typeof body?.startingFen !== "string" || body.startingFen.length > 200 || !body.startingFen.includes(" ") ||
    !(body?.userRating === null || (typeof body?.userRating === "number" && Number.isSafeInteger(body.userRating) && body.userRating >= 0 && body.userRating <= 4000)) ||
    !isValidLines(body?.lines)
  ) {
    return NextResponse.json({ error: "valid gameId, ply, startingFen, userRating, and lines are required" }, { status: 400 });
  }

  const gameId = (body.gameId as string).trim();
  const ownsGame = await prisma.game.findFirst({ where: { id: gameId, userId }, select: { id: true } });
  if (!ownsGame) return NextResponse.json({ error: "game not found" }, { status: 404 });

  await prisma.gameContinuation.upsert({
    where: { userId_gameId_ply: { userId, gameId, ply: body.ply as number } },
    create: {
      userId,
      gameId,
      ply: body.ply as number,
      startingFen: body.startingFen as string,
      userRating: body.userRating as number | null,
      lines: body.lines as object,
    },
    update: {
      startingFen: body.startingFen as string,
      userRating: body.userRating as number | null,
      lines: body.lines as object,
    },
  });
  return NextResponse.json({ ok: true });
}
