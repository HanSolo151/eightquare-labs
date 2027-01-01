import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { parsePgnGame } from "@/lib/games/importPgn";

const MAX_PGN_BYTES = 256 * 1024;

/**
 * Imports a single-game PGN into the user's archive. The game is stored with
 * source "pgn" and a content-hash lichessGameId so re-imports dedupe, then an
 * eval job is enqueued — flags/profiles flow through the normal pipeline.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  const userId = getSessionUserId(session);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const { pgn, playerColor } = body as { pgn?: unknown; playerColor?: unknown };
  if (typeof pgn !== "string" || pgn.trim().length === 0) {
    return NextResponse.json({ error: "paste a PGN first" }, { status: 400 });
  }
  if (pgn.length > MAX_PGN_BYTES) {
    return NextResponse.json({ error: "that PGN is too large" }, { status: 400 });
  }
  if (playerColor !== "white" && playerColor !== "black") {
    return NextResponse.json({ error: "pick which side you played" }, { status: 400 });
  }

  let parsed;
  try {
    parsed = parsePgnGame(pgn, playerColor);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "could not parse PGN" }, { status: 400 });
  }
  if (!parsed) {
    return NextResponse.json({ error: "couldn't read that PGN — check the move text" }, { status: 400 });
  }
  const { game, pgnHash } = parsed;
  const lichessGameId = `pgn:${pgnHash}`;

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.game.findUnique({
      where: { userId_lichessGameId: { userId, lichessGameId } },
      select: { id: true },
    });
    if (existing) return { gameId: existing.id, duplicate: true };

    const created = await tx.game.create({
      data: {
        userId,
        lichessGameId,
        source: "pgn",
        playerColor: game.playerColor,
        opponentUsername: game.opponentUsername,
        opponentRating: game.opponentRating,
        playerRating: game.playerRating,
        moves: game.moves,
        clocks: game.clocks ?? undefined,
        clockInitialSec: game.clockInitialSec,
        clockIncrementSec: game.clockIncrementSec,
        openingName: game.openingName,
        openingEco: game.openingEco,
        result: game.result,
        rated: game.rated,
        speed: game.speed,
        lichessCreatedAt: game.createdAt ? new Date(game.createdAt) : null,
      },
      select: { id: true },
    });
    await tx.vanityEvaluationJob.create({
      data: { userId, gameId: created.id },
    });
    return { gameId: created.id, duplicate: false };
  });

  return NextResponse.json({
    ok: true,
    gameId: result.gameId,
    duplicate: result.duplicate,
    moves: game.moves.length,
  });
}
