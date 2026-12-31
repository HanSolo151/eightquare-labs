import { Chess } from "chess.js";
import { prisma } from "@/lib/prisma";
import { computeGameVectorDetails, normalizeStyleVector } from "@/lib/matching/computeGameVector";
import { findNearestBigshots } from "@/lib/matching/profileMatcher";
import { isStyleVector, PHASES, type MatchPhase, type StyleVector, type VectorCalibration } from "@/lib/matching/vectorSchema";
import type { EvalPoint, GameEval, ParsedGame } from "@/types";
import { mintMomentToken } from "@/lib/moments/shareToken";

export interface MomentPlayedLike {
  name: string;
  phase: MatchPhase;
  distance: number;
}

export interface MomentShareData {
  gameId: string;
  ply: number;
  san: string;
  moveNumber: number;
  moverColor: "white" | "black";
  severity: string;
  flagType: string;
  cpLoss: number | null;
  gamePhase: string;
  /** Position before the flagged move. */
  fen: string;
  /** from/to of the flagged move, for board highlight. */
  lastMove: [string, string] | null;
  opponent: string;
  result: string;
  date: string;
  openingName: string | null;
  playerColor: "white" | "black";
  playedLike: MomentPlayedLike | null;
  sharePath: string;
}

const PHASE_SET = new Set<string>(PHASES);

function flagPhase(gamePhase: string, ply: number): MatchPhase {
  if (PHASE_SET.has(gamePhase)) return gamePhase as MatchPhase;
  if (ply < 20) return "opening";
  if (ply < 80) return "middlegame";
  return "endgame";
}

function flagPosition(moves: string[], ply: number): { fen: string; lastMove: [string, string] | null } | null {
  const chess = new Chess();
  for (let i = 0; i < ply && i < moves.length; i++) {
    try {
      chess.move(moves[i]);
    } catch {
      return null;
    }
  }
  const fen = chess.fen();
  let lastMove: [string, string] | null = null;
  if (ply < moves.length) {
    try {
      const move = chess.move(moves[ply]);
      lastMove = [move.from, move.to];
    } catch {
      lastMove = null;
    }
  }
  return { fen, lastMove };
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

async function loadStyleLibrary() {
  const [profileRows, calibrationRows] = await Promise.all([
    prisma.bigshotPhaseProfile.findMany({
      include: { bigshot: { select: { name: true } } },
    }),
    prisma.bigshotVectorCalibration.findMany(),
  ]);
  const profiles = profileRows.flatMap((row) =>
    PHASE_SET.has(row.phase) && isStyleVector(row.vector)
      ? [{ bigshotId: row.bigshotId, bigshotName: row.bigshot.name, phase: row.phase as MatchPhase, vector: row.vector as StyleVector }]
      : [],
  );
  const calibrationMap = new Map<MatchPhase, VectorCalibration[MatchPhase]>();
  for (const row of calibrationRows) {
    if (PHASE_SET.has(row.phase) && isStyleVector(row.means) && isStyleVector(row.stdDevs)) {
      calibrationMap.set(row.phase as MatchPhase, {
        means: row.means as StyleVector,
        stdDevs: row.stdDevs as StyleVector,
        sampleSize: row.sampleSize,
      });
    }
  }
  return { profiles, calibrationMap };
}

async function playedLikeForPhase(
  game: {
    id: string;
    playerColor: string;
    opponentUsername: string;
    opponentRating: number | null;
    playerRating: number | null;
    moves: unknown;
    clocks: unknown;
    clockInitialSec: number | null;
    clockIncrementSec: number | null;
    openingName: string | null;
    openingEco: string | null;
    result: string;
    rated: boolean;
    speed: string | null;
    lichessCreatedAt: Date | null;
    eval: { points: unknown; engineVersion: string; evaluatedAt: Date } | null;
  },
  phase: MatchPhase,
): Promise<MomentPlayedLike | null> {
  if (!game.eval) return null;
  const moves = Array.isArray(game.moves) ? game.moves.filter((move): move is string => typeof move === "string") : [];
  const points = readEvalPoints(game.eval.points);
  if (moves.length === 0 || points.length === 0) return null;
  const parsed: ParsedGame = {
    id: game.id,
    playerColor: game.playerColor === "black" ? "black" : "white",
    opponentUsername: game.opponentUsername,
    opponentRating: game.opponentRating,
    playerRating: game.playerRating,
    moves,
    clocks: Array.isArray(game.clocks) ? game.clocks.filter((n): n is number => typeof n === "number") : null,
    clockInitialSec: game.clockInitialSec,
    clockIncrementSec: game.clockIncrementSec,
    openingName: game.openingName,
    openingEco: game.openingEco,
    result: game.result === "win" || game.result === "loss" ? game.result : "draw",
    rated: game.rated,
    speed: game.speed,
    createdAt: game.lichessCreatedAt ? game.lichessCreatedAt.getTime() : null,
  };
  const evaluation: GameEval = {
    gameId: game.id,
    points,
    evaluatedAt: game.eval.evaluatedAt.getTime(),
    engineVersion: game.eval.engineVersion,
  };
  const vector = computeGameVectorDetails(parsed, evaluation).vectors[phase];
  const { profiles, calibrationMap } = await loadStyleLibrary();
  const calibration = calibrationMap.get(phase);
  if (!vector || !calibration) return null;
  const normalized = normalizeStyleVector(vector, calibration);
  const phaseProfiles = profiles.filter((profile) => profile.phase === phase);
  const names = new Map(phaseProfiles.map((profile) => [profile.bigshotId, profile.bigshotName]));
  const nearest = findNearestBigshots(normalized, phase, phaseProfiles)[0];
  if (!nearest) return null;
  return { name: names.get(nearest.bigshotId) ?? "Unknown player", phase, distance: nearest.distance };
}

export async function getMomentShareData(gameId: string, ply: number): Promise<MomentShareData | null> {
  const flag = await prisma.flaggedMove.findFirst({
    where: { gameId, ply },
    include: {
      game: {
        include: { eval: { select: { points: true, engineVersion: true, evaluatedAt: true } } },
      },
    },
  });
  if (!flag) return null;
  const game = flag.game;
  const moves = Array.isArray(game.moves) ? game.moves.filter((move): move is string => typeof move === "string") : [];
  const position = flagPosition(moves, flag.ply);
  if (!position) return null;
  const phase = flagPhase(flag.gamePhase, flag.ply);
  const playedLike = await playedLikeForPhase(game, phase).catch(() => null);
  return {
    gameId: game.id,
    ply: flag.ply,
    san: flag.san,
    moveNumber: flag.moveNumber,
    moverColor: flag.color === "black" ? "black" : "white",
    severity: flag.severity,
    flagType: flag.flagType,
    cpLoss: flag.cpLoss,
    gamePhase: flag.gamePhase,
    fen: position.fen,
    lastMove: position.lastMove,
    opponent: game.opponentUsername,
    result: game.result,
    date: (game.lichessCreatedAt ?? game.createdAt).toISOString(),
    openingName: game.openingName,
    playerColor: game.playerColor === "black" ? "black" : "white",
    playedLike,
    sharePath: `/share/moment/${game.id}/${flag.ply}?t=${mintMomentToken(game.id, flag.ply)}`,
  };
}

/** Random gnarly moment: the player's own flagged moves, biased toward the
 * largest eval losses in their archive. */
export async function pickGnarlyMoment(userId: string): Promise<MomentShareData | null> {
  const flags = await prisma.flaggedMove.findMany({
    where: { cpLoss: { not: null }, game: { userId } },
    orderBy: { cpLoss: "desc" },
    take: 300,
    select: {
      gameId: true,
      ply: true,
      color: true,
      game: { select: { playerColor: true } },
    },
  });
  const ownFlags = flags.filter((flag) => flag.color === flag.game.playerColor);
  if (ownFlags.length === 0) return null;
  const pick = ownFlags[Math.floor(Math.random() * ownFlags.length)];
  return getMomentShareData(pick.gameId, pick.ply);
}
