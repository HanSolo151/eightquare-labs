import { prisma } from "@/lib/prisma";
import { extractMoveFeatures } from "@/lib/features/extractFeatures";
import { foldGameIntoSquareBias, type SquareBias, type SquareStats } from "@/lib/bias/updateBiasProfile";
import { computeGameVectorDetails } from "@/lib/matching/computeGameVector";
import {
  PHASES,
  VECTOR_DIMENSIONS,
  isStyleVector,
  type MatchPhase,
  type StyleVector,
  type VectorDimension,
} from "@/lib/matching/vectorSchema";
import type { EvalPoint, GameEval, ParsedGame } from "@/types";

const WINDOW_GAMES = 40;
const VECTOR_GAMES = 15;
const MIN_SNAPSHOT_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface StyleSnapshotData {
  vectors: Partial<Record<MatchPhase, StyleVector>>;
  vectorGames: Partial<Record<MatchPhase, number>>;
  squareBias: SquareBias;
  gameCount: number;
  flagCount: number;
  takenAt: string;
}

function readEvalPoints(value: unknown): EvalPoint[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): EvalPoint[] => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return [];
    const point = entry as Partial<EvalPoint>;
    const validNullable = (item: unknown) => item === null || typeof item === "number";
    if (!Number.isInteger(point.ply) || !validNullable(point.cpBefore) || !validNullable(point.cpAfter)
      || !validNullable(point.mateBefore) || !validNullable(point.mateAfter) || typeof point.depth !== "number"
      || !(point.bestMoveUci === null || typeof point.bestMoveUci === "string")) return [];
    return [point as EvalPoint];
  });
}

function readSquareBias(value: unknown): SquareBias {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const bias: SquareBias = {};
  for (const [square, stats] of Object.entries(value as Record<string, unknown>)) {
    if (typeof stats !== "object" || stats === null) continue;
    const s = stats as Partial<SquareStats>;
    if (typeof s.moveCount !== "number" || typeof s.flaggedCount !== "number") continue;
    bias[square] = {
      moveCount: s.moveCount,
      flaggedCount: s.flaggedCount,
      totalCpLoss: typeof s.totalCpLoss === "number" ? s.totalCpLoss : 0,
      clockDataCount: typeof s.clockDataCount === "number" ? s.clockDataCount : 0,
      under30Count: typeof s.under30Count === "number" ? s.under30Count : 0,
      flagTypeCounts: typeof s.flagTypeCounts === "object" && s.flagTypeCounts !== null ? s.flagTypeCounts as Record<string, number> : {},
      flaggedPositions: Array.isArray(s.flaggedPositions) ? s.flaggedPositions as { gameId: string; ply: number }[] : [],
    };
  }
  return bias;
}

function readVectors(value: unknown): Partial<Record<MatchPhase, StyleVector>> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const out: Partial<Record<MatchPhase, StyleVector>> = {};
  for (const phase of PHASES) {
    const vector = (value as Record<string, unknown>)[phase];
    if (isStyleVector(vector)) out[phase] = vector;
  }
  return out;
}

/** Fold the user's most recent games into a rolling-window snapshot and
 * persist it — at most once per week. Safe to call fire-and-forget. */
export async function recordStyleSnapshot(userId: string): Promise<void> {
  const latest = await prisma.styleSnapshot.findFirst({
    where: { userId },
    orderBy: { takenAt: "desc" },
    select: { takenAt: true },
  });
  if (latest && Date.now() - latest.takenAt.getTime() < MIN_SNAPSHOT_AGE_MS) return;

  const games = await prisma.game.findMany({
    where: { userId },
    orderBy: [{ lichessCreatedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take: WINDOW_GAMES,
    select: {
      id: true, playerColor: true, opponentUsername: true, opponentRating: true, playerRating: true,
      moves: true, clocks: true, clockInitialSec: true, clockIncrementSec: true,
      openingName: true, openingEco: true, result: true, rated: true, speed: true, lichessCreatedAt: true,
      eval: { select: { points: true, engineVersion: true, evaluatedAt: true } },
      flags: { select: { gameId: true, ply: true, cpLoss: true, flagType: true, color: true } },
    },
  });
  if (games.length === 0) return;

  const squareBias: SquareBias = {};
  const vectorSums: Record<MatchPhase, Record<VectorDimension, number>> = {
    opening: Object.fromEntries(VECTOR_DIMENSIONS.map((d) => [d, 0])) as Record<VectorDimension, number>,
    middlegame: Object.fromEntries(VECTOR_DIMENSIONS.map((d) => [d, 0])) as Record<VectorDimension, number>,
    endgame: Object.fromEntries(VECTOR_DIMENSIONS.map((d) => [d, 0])) as Record<VectorDimension, number>,
  };
  const vectorCounts: Record<MatchPhase, number> = { opening: 0, middlegame: 0, endgame: 0 };
  let flagCount = 0;

  for (const [index, game] of games.entries()) {
    const playerColor: "white" | "black" = game.playerColor === "black" ? "black" : "white";
    const moves = Array.isArray(game.moves) ? game.moves.filter((move): move is string => typeof move === "string") : [];
    if (moves.length === 0) continue;
    const parsed: ParsedGame = {
      id: game.id,
      playerColor,
      opponentUsername: game.opponentUsername,
      opponentRating: game.opponentRating,
      playerRating: game.playerRating,
      moves,
      clocks: Array.isArray(game.clocks) && game.clocks.every((c) => typeof c === "number" && Number.isFinite(c)) ? game.clocks as number[] : null,
      clockInitialSec: game.clockInitialSec,
      clockIncrementSec: game.clockIncrementSec,
      openingName: game.openingName,
      openingEco: game.openingEco,
      result: game.result === "win" || game.result === "loss" ? game.result : "draw",
      rated: game.rated,
      speed: game.speed,
      createdAt: game.lichessCreatedAt?.getTime() ?? null,
    };
    const features = extractMoveFeatures(parsed);
    const playerFlags = game.flags
      .filter((flag) => flag.color === playerColor)
      .map((flag) => ({ gameId: flag.gameId, ply: flag.ply, cpLoss: flag.cpLoss, flagType: flag.flagType as never, color: playerColor }));
    flagCount += new Set(playerFlags.map((flag) => flag.ply)).size;
    foldGameIntoSquareBias(squareBias, moves, features, playerFlags, playerColor);

    if (index < VECTOR_GAMES && game.eval) {
      const points = readEvalPoints(game.eval.points);
      if (points.length > 0) {
        const evaluation: GameEval = {
          gameId: game.id,
          points,
          evaluatedAt: game.eval.evaluatedAt.getTime(),
          engineVersion: game.eval.engineVersion,
        };
        const vectors = computeGameVectorDetails(parsed, evaluation).vectors;
        for (const phase of PHASES) {
          const vector = vectors[phase];
          if (!vector) continue;
          vectorCounts[phase]++;
          for (const dimension of VECTOR_DIMENSIONS) vectorSums[phase][dimension] += vector[dimension];
        }
      }
    }
  }

  const vectors: Partial<Record<MatchPhase, StyleVector>> = {};
  for (const phase of PHASES) {
    if (vectorCounts[phase] === 0) continue;
    vectors[phase] = Object.fromEntries(
      VECTOR_DIMENSIONS.map((dimension) => [dimension, vectorSums[phase][dimension] / vectorCounts[phase]]),
    ) as StyleVector;
  }

  await prisma.styleSnapshot.create({
    data: {
      userId,
      vectors: vectors as object,
      squareBias: squareBias as object,
      gameCount: games.length,
      flagCount,
    },
  });
}

export async function getStyleSnapshots(userId: string): Promise<StyleSnapshotData[]> {
  const rows = await prisma.styleSnapshot.findMany({
    where: { userId },
    orderBy: { takenAt: "asc" },
    select: { vectors: true, squareBias: true, gameCount: true, flagCount: true, takenAt: true },
  });
  return rows.map((row) => ({
    vectors: readVectors(row.vectors),
    vectorGames: {},
    squareBias: readSquareBias(row.squareBias),
    gameCount: row.gameCount,
    flagCount: row.flagCount,
    takenAt: row.takenAt.toISOString(),
  }));
}

export interface GhostSquare {
  square: string;
  /** flagged-rate delta vs baseline: positive = more flags now, negative = cooled off. */
  delta: number;
  /** Normalized |delta| in 0..1 for color intensity. */
  intensity: number;
  flaggedCount: number;
  moveCount: number;
  flaggedPositions: { gameId: string; ply: number }[];
}

export interface GhostHeatmapDelta {
  squares: GhostSquare[];
  baselineLabel: string;
  currentLabel: string;
}

const SQUARES = Array.from({ length: 64 }, (_, index) => `${String.fromCharCode(97 + index % 8)}${8 - Math.floor(index / 8)}`);

/** "Then vs now" square deltas between the earliest and latest snapshots.
 * Returns null until at least two snapshots exist. */
export async function getGhostHeatmapDelta(userId: string): Promise<GhostHeatmapDelta | null> {
  const snapshots = await getStyleSnapshots(userId);
  if (snapshots.length < 2) return null;
  const baseline = snapshots[0]!;
  const current = snapshots[snapshots.length - 1]!;
  const deltas: GhostSquare[] = [];
  let maxAbs = 0;
  for (const square of SQUARES) {
    const now = current.squareBias[square];
    const then = baseline.squareBias[square];
    const nowRate = now && now.moveCount >= 5 ? now.flaggedCount / now.moveCount : null;
    const thenRate = then && then.moveCount >= 5 ? then.flaggedCount / then.moveCount : null;
    if (nowRate === null || thenRate === null) continue;
    const delta = nowRate - thenRate;
    maxAbs = Math.max(maxAbs, Math.abs(delta));
    deltas.push({
      square,
      delta,
      intensity: 0,
      flaggedCount: now?.flaggedCount ?? 0,
      moveCount: now?.moveCount ?? 0,
      flaggedPositions: now?.flaggedPositions ?? [],
    });
  }
  if (deltas.length === 0 || maxAbs === 0) return null;
  for (const entry of deltas) entry.intensity = Math.abs(entry.delta) / maxAbs;
  const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return { squares: deltas, baselineLabel: fmt(baseline.takenAt), currentLabel: fmt(current.takenAt) };
}

export interface StyleDriftEntry {
  phase: MatchPhase;
  dimension: VectorDimension;
  label: string;
  before: number;
  after: number;
  delta: number;
}

export interface StyleDrift {
  entries: StyleDriftEntry[];
  baselineLabel: string;
  currentLabel: string;
  gameCount: number;
}

const DIMENSION_LABELS: Record<VectorDimension, string> = {
  materialAggression: "Material appetite",
  kingSafetyDelta: "King-safety care",
  pieceActivityDifferential: "Piece activity",
  pawnStructureBucket: "Pawn-structure openness",
  evalVolatility: "Eval volatility",
};

/** Per-dimension style-vector drift between the earliest and latest snapshot.
 * Vectors are raw (uncalibrated) means over each window's evaluated games. */
export async function getStyleDrift(userId: string): Promise<StyleDrift | null> {
  const snapshots = await getStyleSnapshots(userId);
  if (snapshots.length < 2) return null;
  const baseline = snapshots[0]!;
  const current = snapshots[snapshots.length - 1]!;
  const entries: StyleDriftEntry[] = [];
  for (const phase of PHASES) {
    const before = baseline.vectors[phase];
    const after = current.vectors[phase];
    if (!before || !after) continue;
    for (const dimension of VECTOR_DIMENSIONS) {
      entries.push({
        phase,
        dimension,
        label: DIMENSION_LABELS[dimension],
        before: before[dimension],
        after: after[dimension],
        delta: after[dimension] - before[dimension],
      });
    }
  }
  if (entries.length === 0) return null;
  const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return {
    entries: entries.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)),
    baselineLabel: fmt(baseline.takenAt),
    currentLabel: fmt(current.takenAt),
    gameCount: current.gameCount,
  };
}
