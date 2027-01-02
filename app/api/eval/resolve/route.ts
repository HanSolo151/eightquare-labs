import { Chess } from "chess.js";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { fetchCloudEval } from "@/lib/lichess/fetchGames";
import { prisma } from "@/lib/prisma";
import { StockfishCli } from "@/lib/eval/stockfishCli";
import { resolveCriticalMove } from "@/lib/eval/resolveCriticalMove";
import { acquireCriticalStockfishSlot } from "@/lib/eval/criticalStockfishSlots";
import { parseLichessExportPointAtPly } from "@/lib/lichess/exportAnalysis";
import type { EvalPoint } from "@/types";

const SERVER_DEPTH = 16;

function validStoredPoint(value: unknown, ply: number): EvalPoint | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const point = value as Partial<EvalPoint>;
  if (point.ply !== ply || typeof point.depth !== "number") return null;
  if (![point.cpBefore, point.cpAfter, point.mateBefore, point.mateAfter].every((score) => score === null || typeof score === "number")) return null;
  return point as EvalPoint;
}

function movesToFen(moves: string[], targetPly: number): { before: string; after: string } | null {
  const chess = new Chess();
  for (let ply = 0; ply < targetPly; ply++) if (!chess.move(moves[ply])) return null;
  const before = chess.fen();
  if (!chess.move(moves[targetPly])) return null;
  return { before, after: chess.fen() };
}

async function persist(gameId: string, point: EvalPoint, source: string) {
  await prisma.criticalMoveEval.upsert({
    where: { gameId_ply: { gameId, ply: point.ply } },
    create: {
      gameId, ply: point.ply, cpBefore: point.cpBefore, cpAfter: point.cpAfter,
      mateBefore: point.mateBefore, mateAfter: point.mateAfter, depth: point.depth,
      bestMoveUci: point.bestMoveUci, source,
    },
    update: {
      cpBefore: point.cpBefore, cpAfter: point.cpAfter, mateBefore: point.mateBefore,
      mateAfter: point.mateAfter, depth: point.depth, bestMoveUci: point.bestMoveUci, source,
    },
  });
}

export async function POST(request: NextRequest) {
  const session = await auth();
  const userId = getSessionUserId(session);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const linked = await prisma.chessAccount.findFirst({ where: { userId, provider: "lichess", isVerified: true }, select: { id: true } });
  if (!linked) return NextResponse.json({ error: "verified Lichess account required" }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "invalid JSON" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "invalid request" }, { status: 400 });
  const { gameId, ply } = body as { gameId?: unknown; ply?: unknown };
  if (typeof gameId !== "string" || !Number.isSafeInteger(ply) || (ply as number) < 0) return NextResponse.json({ error: "gameId and ply are required" }, { status: 400 });
  const game = await prisma.game.findFirst({
    where: { id: gameId, userId, source: "lichess" },
    include: { eval: true, flags: { where: { ply: ply as number }, select: { id: true } } },
  });
  if (!game) return NextResponse.json({ error: "game not found" }, { status: 404 });
  if (game.flags.length === 0) return NextResponse.json({ error: "only flagged critical moves can be resolved" }, { status: 403 });
  const moves = Array.isArray(game.moves) && game.moves.every((move): move is string => typeof move === "string") ? game.moves : null;
  if (!moves || (ply as number) >= moves.length) return NextResponse.json({ error: "invalid game move sequence" }, { status: 400 });
  const fen = movesToFen(moves, ply as number);
  if (!fen) return NextResponse.json({ error: "invalid game move sequence" }, { status: 400 });

  // Cloud lookup is first; the shared Lichess client serializes it with sync
  // and applies the same 429 cooldown and bounded exponential retry.
  const storedEvalPoint = game.eval && Array.isArray(game.eval.points)
    ? validStoredPoint(game.eval.points[ply as number], ply as number)
    : null;
  const exportPoint = storedEvalPoint?.source === "lichess_export"
    ? storedEvalPoint
    : parseLichessExportPointAtPly(game.eval?.exportAnalysis, ply as number, moves.length);
  const resolution = await resolveCriticalMove({
    ply: ply as number,
    cloud: async () => ({ before: await fetchCloudEval(fen.before), after: await fetchCloudEval(fen.after) }),
    exported: exportPoint,
    stockfish: async () => {
      const release = await acquireCriticalStockfishSlot();
      let engine: StockfishCli | null = null;
      try {
        engine = await StockfishCli.create();
        return { before: await engine.evaluate(fen.before, SERVER_DEPTH), after: await engine.evaluate(fen.after, SERVER_DEPTH) };
      } finally {
        engine?.close();
        release();
      }
    },
  });
  await persist(game.id, resolution.point, resolution.source);
  return NextResponse.json(resolution);
}
