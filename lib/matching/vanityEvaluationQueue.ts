import { Prisma } from "@prisma/client";
import { MATCHING_CONFIG } from "@/config/matching";
import { Chess } from "chess.js";
import { buildPlayerProfile, extractAllMoveFeatures } from "@/lib/features/extractFeatures";
import { flagMoves, FULL_CONFIDENCE_MIN_DEPTH } from "@/lib/flags/flagEngine";
import { annotateFlagFindability } from "@/lib/flags/flagFindability";
import { StockfishCli } from "@/lib/eval/stockfishCli";
import { normalizeEvalPoint } from "@/lib/eval/moveSequence";
import { updateWeaknessProfile } from "@/lib/profile/weaknessProfile";
import { prisma } from "@/lib/prisma";
import type { EvalPoint, GameEval, ParsedGame, WeaknessProfile } from "@/types";

const CRITICAL_EVAL_DEPTH = MATCHING_CONFIG.INGEST_EVAL_DEPTH;
const EVAL_ENGINE_VERSION = `stockfish-19-lite-critical-depth${CRITICAL_EVAL_DEPTH}-v1`;
const LEASE_MS = MATCHING_CONFIG.VANITY_EVAL_JOB_LEASE_MINUTES * 60 * 1000;

function stringArray(value: unknown): string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string") ? value : [];
}

function numberArray(value: unknown): number[] | null {
  return Array.isArray(value) && value.every((entry) => typeof entry === "number" && Number.isFinite(entry)) ? value : null;
}

function toParsedGame(game: {
  id: string; playerColor: string; opponentUsername: string; opponentRating: number | null; playerRating: number | null;
  moves: unknown; clocks: unknown; clockInitialSec: number | null; clockIncrementSec: number | null; openingName: string | null;
  openingEco: string | null; result: string; rated: boolean; speed: string | null; lichessCreatedAt: Date | null;
}): ParsedGame {
  const playerColor = game.playerColor === "black" ? "black" : "white";
  const result = game.result === "win" || game.result === "loss" ? game.result : "draw";
  return {
    id: game.id,
    playerColor,
    opponentUsername: game.opponentUsername,
    opponentRating: game.opponentRating,
    playerRating: game.playerRating,
    moves: stringArray(game.moves),
    clocks: numberArray(game.clocks),
    clockInitialSec: game.clockInitialSec,
    clockIncrementSec: game.clockIncrementSec,
    openingName: game.openingName,
    openingEco: game.openingEco,
    result,
    rated: game.rated,
    speed: game.speed,
    createdAt: game.lichessCreatedAt?.getTime() ?? null,
  };
}

function emptyWeaknessProfile(username: string): WeaknessProfile {
  return { username, patterns: [], evaluatedGameIds: [], gamesEvaluated: 0, gamesFetched: 0, confidence: "low", builtAt: Date.now() };
}

function weaknessProfileFromRow(row: { patterns: unknown; evaluatedGameIds: unknown; gamesEvaluated: number; gamesFetched: number; confidence: string; builtAt: Date } | null, username: string): WeaknessProfile {
  if (!row) return emptyWeaknessProfile(username);
  return {
    username,
    patterns: Array.isArray(row.patterns) ? row.patterns as WeaknessProfile["patterns"] : [],
    evaluatedGameIds: stringArray(row.evaluatedGameIds),
    gamesEvaluated: row.gamesEvaluated,
    gamesFetched: row.gamesFetched,
    confidence: row.confidence === "high" || row.confidence === "medium" ? row.confidence : "low",
    builtAt: row.builtAt.getTime(),
  };
}

async function claimNextJob(now: Date): Promise<string | null> {
  const staleBefore = new Date(now.getTime() - LEASE_MS);
  const claimed = await prisma.$queryRaw<Array<{ id: string }>>`
    UPDATE "VanityEvaluationJob"
    SET "status" = 'processing', "attempts" = "attempts" + 1, "lockedAt" = ${now}, "updatedAt" = ${now}
    WHERE "id" = (
      SELECT job."id" FROM "VanityEvaluationJob" AS job
      JOIN "Game" AS game ON game."id" = job."gameId"
      WHERE (job."status" = 'queued' AND job."availableAt" <= ${now})
         OR (job."status" = 'processing' AND job."lockedAt" < ${staleBefore})
      ORDER BY job."priority" DESC, game."lichessCreatedAt" DESC NULLS LAST, job."availableAt" ASC, job."createdAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING "id"
  `;
  return claimed[0]?.id ?? null;
}

export interface VanityQueueRunResult {
  claimed: boolean;
  completed: boolean;
}

export async function processNextVanityEvaluation(now = new Date()): Promise<VanityQueueRunResult> {
  const jobId = await claimNextJob(now);
  if (!jobId) return { claimed: false, completed: false };
  const job = await prisma.vanityEvaluationJob.findUnique({
    where: { id: jobId },
    include: { game: { include: { eval: true } }, user: { select: { username: true } } },
  });
  if (!job) return { claimed: true, completed: false };

  const game = toParsedGame(job.game);
  if (game.moves.length === 0) {
    await prisma.vanityEvaluationJob.update({ where: { id: job.id }, data: { status: "complete", lockedAt: null, checkpoint: Prisma.DbNull, lastError: null } });
    return { claimed: true, completed: true };
  }

  let engine: StockfishCli | null = null;
  try {
    let gameEval: GameEval;
    if (job.game.eval) {
      gameEval = {
        gameId: job.game.id,
        points: Array.isArray(job.game.eval.points) ? job.game.eval.points as unknown as EvalPoint[] : [],
        evaluatedAt: job.game.eval.evaluatedAt.getTime(),
        engineVersion: job.game.eval.engineVersion,
      };
    } else {
      // Full-game server Stockfish was removed. Sync/export or browser deep
      // evaluation must provide the game-wide base before flags can be derived.
      await prisma.vanityEvaluationJob.update({ where: { id: job.id }, data: { status: "complete", lockedAt: null, checkpoint: Prisma.DbNull, lastError: null } });
      return { claimed: true, completed: true };
    }

    if (gameEval.points.length !== game.moves.length) {
      // Export-only rows contain sparse annotations for later critical-move
      // resolution, not a full-game evaluation. Do not count them as evaluated
      // or pass them to the flag engine.
      await prisma.vanityEvaluationJob.update({ where: { id: job.id }, data: { status: "complete", lockedAt: null, checkpoint: Prisma.DbNull, lastError: null } });
      return { claimed: true, completed: true };
    }

    // Recompute flags even when the game already has a saved evaluation. This
    // lets queued jobs apply the current flag rules without paying for another
    // Stockfish pass, and prevents old stored flags from becoming permanent.
    const userGamesRows = await prisma.game.findMany({
      where: { userId: job.userId },
      select: {
        id: true, playerColor: true, opponentUsername: true, opponentRating: true, playerRating: true, moves: true,
        clocks: true, clockInitialSec: true, clockIncrementSec: true, openingName: true, openingEco: true, result: true,
        rated: true, speed: true, lichessCreatedAt: true,
      },
    });
    const userGames = userGamesRows.map(toParsedGame);
    const features = extractAllMoveFeatures(userGames);
    const playerProfile = buildPlayerProfile(job.user.username, userGames, features);
    const weaknessRow = await prisma.weaknessProfileRow.findUnique({ where: { userId: job.userId } });
    const weaknessProfile = weaknessProfileFromRow(weaknessRow, job.user.username);
    const gameFeatures = features.filter((feature) => feature.gameId === game.id);

    const initialFlags = flagMoves(gameFeatures, playerProfile, weaknessProfile, gameEval, game.playerColor, game.result);
    const existingCriticalPlies = await prisma.flaggedMove.findMany({ where: { gameId: game.id }, select: { ply: true } });
    const criticalPlies = new Set([
      ...initialFlags.filter((flag) => flag.color === game.playerColor).map((flag) => flag.ply),
      ...existingCriticalPlies.map((flag) => flag.ply),
    ]);
    if (gameEval.points.some((point) => point.depth < FULL_CONFIDENCE_MIN_DEPTH) && criticalPlies.size > 0) {
      engine ??= await StockfishCli.create();
      const chess = new Chess();
      const byPly = new Map(gameEval.points.map((point) => [point.ply, point]));
      for (let ply = 0; ply < game.moves.length; ply++) {
        const beforeFen = chess.fen();
        const move = chess.move(game.moves[ply]);
        if (!move) throw new Error(`Invalid SAN at critical eval ply ${ply}`);
        if (criticalPlies.has(ply) && (byPly.get(ply)?.depth ?? 0) < FULL_CONFIDENCE_MIN_DEPTH) {
          const before = await engine.evaluate(beforeFen, CRITICAL_EVAL_DEPTH);
          const after = await engine.evaluate(chess.fen(), CRITICAL_EVAL_DEPTH);
          const point = { ...normalizeEvalPoint(ply, before, after), source: "server_stockfish" as const };
          byPly.set(ply, point);
        }
      }
      gameEval = { ...gameEval, points: gameEval.points.map((point) => byPly.get(point.ply) ?? point) };
    }

    const flags = flagMoves(gameFeatures, playerProfile, weaknessProfile, gameEval, game.playerColor, game.result);
    await annotateFlagFindability(flags, game.moves, gameEval, game.playerColor, game.playerRating, game.opponentRating);
    updateWeaknessProfile(weaknessProfile, game.id, gameEval, gameFeatures, game.playerColor);

    await prisma.$transaction(async (tx) => {
      await tx.gameEval.upsert({
        where: { gameId: game.id },
        create: { gameId: game.id, points: gameEval.points as unknown as Prisma.InputJsonValue, engineVersion: gameEval.engineVersion || EVAL_ENGINE_VERSION, source: "server_stockfish" },
        update: {
          points: gameEval.points as unknown as Prisma.InputJsonValue,
          engineVersion: gameEval.engineVersion,
          source: gameEval.points.some((point) => point.source === "server_stockfish") ? "mixed" : job.game.eval?.source ?? "unknown",
        },
      });
      for (const point of gameEval.points) {
        if (point.source !== "server_stockfish") continue;
        await tx.criticalMoveEval.upsert({
          where: { gameId_ply: { gameId: game.id, ply: point.ply } },
          create: { gameId: game.id, ply: point.ply, cpBefore: point.cpBefore, cpAfter: point.cpAfter, mateBefore: point.mateBefore, mateAfter: point.mateAfter, depth: point.depth, bestMoveUci: point.bestMoveUci, source: "server_stockfish" },
          update: { cpBefore: point.cpBefore, cpAfter: point.cpAfter, mateBefore: point.mateBefore, mateAfter: point.mateAfter, depth: point.depth, bestMoveUci: point.bestMoveUci, source: "server_stockfish" },
        });
      }
      await tx.flaggedMove.deleteMany({ where: { gameId: game.id } });
      if (flags.length > 0) {
        await tx.flaggedMove.createMany({
          data: flags.map((flag) => ({
            gameId: game.id,
            ply: flag.ply,
            moveNumber: flag.moveNumber,
            san: flag.san,
            color: flag.color,
            flagType: flag.flagType,
            timeSpentSec: flag.timeSpentSec,
            phaseAvgSec: flag.phaseAvgSec,
            timeRatio: flag.timeRatio,
            ratio: flag.ratio,
            clockRemainingSec: flag.clockRemainingSec,
            gamePhase: flag.gamePhase,
            cpLoss: flag.cpLoss,
            causality: flag.causality as unknown as Prisma.InputJsonValue,
            matchedWeaknessId: flag.matchedWeaknessId,
            styleDeviationScore: flag.styleDeviationScore,
            absoluteAnomalyScore: flag.absoluteAnomalyScore,
            severity: flag.severity,
            severityBreakdown: flag.severityBreakdown as unknown as Prisma.InputJsonValue,
            pivotMove: flag.pivotMove ? flag.pivotMove as unknown as Prisma.InputJsonValue : undefined,
            cascadeMeta: flag.cascadeMeta ? flag.cascadeMeta as unknown as Prisma.InputJsonValue : undefined,
            findability: flag.findability ? flag.findability as unknown as Prisma.InputJsonValue : undefined,
            evalConfidence: flag.evalConfidence,
            explanation: flag.explanation,
          })),
        });
      }
      await tx.weaknessProfileRow.upsert({
        where: { userId: job.userId },
        create: {
          userId: job.userId,
          patterns: weaknessProfile.patterns as unknown as Prisma.InputJsonValue,
          evaluatedGameIds: weaknessProfile.evaluatedGameIds as unknown as Prisma.InputJsonValue,
          gamesEvaluated: weaknessProfile.gamesEvaluated,
          gamesFetched: weaknessProfile.gamesFetched,
          confidence: weaknessProfile.confidence,
        },
        update: {
          patterns: weaknessProfile.patterns as unknown as Prisma.InputJsonValue,
          evaluatedGameIds: weaknessProfile.evaluatedGameIds as unknown as Prisma.InputJsonValue,
          gamesEvaluated: weaknessProfile.gamesEvaluated,
          gamesFetched: weaknessProfile.gamesFetched,
          confidence: weaknessProfile.confidence,
        },
      });
    });

    await prisma.vanityEvaluationJob.update({
      where: { id: job.id },
      data: { status: "complete", lockedAt: null, checkpoint: Prisma.DbNull, lastError: null },
    });
    return { claimed: true, completed: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown evaluation failure";
    const exhausted = job.attempts >= MATCHING_CONFIG.VANITY_EVAL_JOB_MAX_ATTEMPTS;
    const backoffMinutes = Math.min(
      MATCHING_CONFIG.VANITY_EVAL_JOB_RETRY_MAX_MINUTES,
      MATCHING_CONFIG.VANITY_EVAL_JOB_RETRY_BASE_MINUTES * 2 ** Math.max(0, job.attempts - 1),
    );
    await prisma.vanityEvaluationJob.update({
      where: { id: job.id },
      data: {
        status: exhausted ? "failed" : "queued",
        lockedAt: null,
        availableAt: new Date(now.getTime() + backoffMinutes * 60 * 1000),
        lastError: message.slice(0, 2_000),
      },
    });
    console.error("Vanity evaluation job failed", { jobId: job.id, attempts: job.attempts, exhausted, error });
    return { claimed: true, completed: false };
  } finally {
    engine?.close();
  }
}
