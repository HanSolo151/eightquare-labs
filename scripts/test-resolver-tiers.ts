import { loadEnvConfig } from "@next/env";
import { Chess } from "chess.js";
import { prisma } from "../lib/prisma";
import { fetchCloudEval } from "../lib/lichess/fetchGames";
import { parseLichessExportPointAtPly } from "../lib/lichess/exportAnalysis";
import { resolveCriticalMove, type CriticalEvalSource } from "../lib/eval/resolveCriticalMove";
import { acquireCriticalStockfishSlot } from "../lib/eval/criticalStockfishSlots";
import { StockfishCli } from "../lib/eval/stockfishCli";
import type { EvalPoint } from "../types";

loadEnvConfig(process.cwd());
const SERVER_DEPTH = 16;

function positions(game: { id: string; moves: unknown; eval: { exportAnalysis: unknown } | null; flags: Array<{ ply: number }> }) {
  if (!Array.isArray(game.moves) || !game.moves.every((move): move is string => typeof move === "string")) return [];
  const moves = game.moves;
  return game.flags.flatMap(({ ply }) => {
    const chess = new Chess();
    for (let index = 0; index < ply; index++) if (!chess.move(moves[index])) return [];
    const before = chess.fen();
    if (!chess.move(moves[ply])) return [];
    return [{ gameId: game.id, ply, before, after: chess.fen(), moveCount: moves.length,
      exported: parseLichessExportPointAtPly(game.eval?.exportAnalysis, ply, moves.length) }];
  });
}

async function save(gameId: string, point: EvalPoint, source: CriticalEvalSource) {
  await prisma.criticalMoveEval.upsert({
    where: { gameId_ply: { gameId, ply: point.ply } },
    create: { gameId, ply: point.ply, cpBefore: point.cpBefore, cpAfter: point.cpAfter, mateBefore: point.mateBefore, mateAfter: point.mateAfter, depth: point.depth, bestMoveUci: point.bestMoveUci, source },
    update: { cpBefore: point.cpBefore, cpAfter: point.cpAfter, mateBefore: point.mateBefore, mateAfter: point.mateAfter, depth: point.depth, bestMoveUci: point.bestMoveUci, source },
  });
}

async function resolveOne(position: ReturnType<typeof positions>[number], cloudValues: { before: Awaited<ReturnType<typeof fetchCloudEval>>; after: Awaited<ReturnType<typeof fetchCloudEval>> }, requireSource: CriticalEvalSource) {
  const result = await resolveCriticalMove({
    ply: position.ply,
    cloud: async () => ({ before: cloudValues.before, after: cloudValues.after }),
    exported: position.exported,
    stockfish: async () => {
      const release = await acquireCriticalStockfishSlot();
      let engine: StockfishCli | null = null;
      try {
        engine = await StockfishCli.create();
        return { before: await engine.evaluate(position.before, SERVER_DEPTH), after: await engine.evaluate(position.after, SERVER_DEPTH) };
      } finally { engine?.close(); release(); }
    },
  });
  if (result.source !== requireSource) throw new Error(`Expected ${requireSource}, received ${result.source} at ${position.gameId}:${position.ply}.`);
  await save(position.gameId, result.point, result.source);
  const persisted = await prisma.criticalMoveEval.findUnique({ where: { gameId_ply: { gameId: position.gameId, ply: position.ply } }, select: { source: true } });
  if (persisted?.source !== requireSource) throw new Error(`Persisted source mismatch at ${position.gameId}:${position.ply}: ${persisted?.source ?? "missing"}.`);
  console.log(`PASS ${requireSource} at ${position.gameId}:${position.ply}`);
}

async function main() {
  const username = process.env.TEST_LICHESS_USERNAME?.trim();
  if (!username || !/^[A-Za-z0-9_-]{2,30}$/.test(username)) throw new Error("Set TEST_LICHESS_USERNAME to a controlled, locally linked, verified Lichess account.");
  const account = await prisma.chessAccount.findFirst({ where: { provider: "lichess", isVerified: true, username: { equals: username, mode: "insensitive" } }, select: { userId: true } });
  if (!account) throw new Error("No verified local Lichess account matches TEST_LICHESS_USERNAME.");
  const games = await prisma.game.findMany({ where: { userId: account.userId, source: "lichess", flags: { some: {} } }, orderBy: { lichessCreatedAt: "desc" }, take: 100,
    select: { id: true, moves: true, eval: { select: { exportAnalysis: true } }, flags: { select: { ply: true, color: true } } } });
  const candidates = games.flatMap(positions);
  const completed = new Set<CriticalEvalSource>();
  for (const position of candidates) {
    if (completed.size === 3) break;
    const before = await fetchCloudEval(position.before);
    const after = await fetchCloudEval(position.after);
    const cloudHit = before !== null && after !== null;
    const source: CriticalEvalSource = cloudHit ? "lichess_cloud" : position.exported ? "lichess_export" : "server_stockfish";
    if (completed.has(source)) continue;
    await resolveOne(position, { before, after }, source);
    completed.add(source);
  }
  const missing = (["lichess_cloud", "lichess_export", "server_stockfish"] as const).filter((source) => !completed.has(source));
  if (missing.length) throw new Error(`Missing controlled-account position(s) for: ${missing.join(", ")}. No strangers' games were used.`);
}

main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Resolver tier check failed."); process.exitCode = 1; }).finally(() => prisma.$disconnect());
