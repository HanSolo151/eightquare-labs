import { Chess } from "chess.js";
import { prisma } from "@/lib/prisma";
import { gameSourceWhere, type SourceFilter } from "@/lib/dashboard/sourceFilter";

const SKIP_COOLDOWN_DAYS = 3;
const SKIP_RETIRE_THRESHOLD = 3;

export interface DailyPuzzle {
  gameId: string;
  ply: number;
  fenBefore: string;
  playerColor: "white" | "black";
  opponentUsername: string;
  cpLoss: number | null;
  mateBefore: number | null;
  mateAfter: number | null;
  severity: string;
  tacticalSeed: boolean;
}

export interface DailyPuzzleSnapshot {
  puzzle: DailyPuzzle | null;
  trackingAvailable: boolean;
  hasFlaggedPositions: boolean;
}

function isMissingTable(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2021";
}

export async function getDailyPuzzle(userId: string, source: SourceFilter = "all"): Promise<DailyPuzzleSnapshot> {
  const [flags, statesResult, resolvedResult] = await Promise.all([
    prisma.flaggedMove.findMany({
      where: { game: { userId, ...gameSourceWhere(source) } },
      orderBy: { cpLoss: { sort: "desc", nulls: "first" } },
      select: {
        ply: true, cpLoss: true, mateBefore: true, mateAfter: true, severity: true, color: true, flagType: true,
        game: {
          select: {
            id: true, moves: true, playerColor: true, opponentUsername: true,
            criticalEvals: { select: { ply: true, bestMoveUci: true } },
          },
        },
      },
    }),
    prisma.dailyPuzzleState.findMany({ where: { userId } })
      .then((items) => ({ items, available: true as const }))
      .catch((error: unknown) => {
        if (isMissingTable(error)) return { items: [], available: false as const };
        throw error;
      }),
    prisma.resolvedSparPosition.findMany({ where: { userId }, select: { gameId: true, ply: true } })
      .then((items) => ({ items, available: true as const }))
      .catch((error: unknown) => {
        if (isMissingTable(error)) return { items: [], available: false as const };
        throw error;
      }),
  ]);
  const playerFlags = flags.filter((flag) => flag.color === flag.game.playerColor);
  if (!statesResult.available || !resolvedResult.available) {
    return { puzzle: null, trackingAvailable: false, hasFlaggedPositions: playerFlags.length > 0 };
  }
  const states = statesResult.items;
  const resolved = resolvedResult.items;
  const severityRank: Record<string, number> = { high: 3, medium: 2, low: 1 };

  const stateByKey = new Map(states.map((state) => [`${state.gameId}:${state.ply}`, state]));
  const resolvedKeys = new Set(resolved.map((item) => `${item.gameId}:${item.ply}`));
  const cooldownMs = SKIP_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const candidates: Array<{ flag: (typeof playerFlags)[number]; fenBefore: string; tacticalSeed: boolean }> = [];
  for (const flag of playerFlags) {
    const { game } = flag;
    const key = `${game.id}:${flag.ply}`;
    const state = stateByKey.get(key);
    if (resolvedKeys.has(key) || state?.status === "solved" || state?.status === "deferred") continue;
    if (state?.lastSkippedAt && now - state.lastSkippedAt.getTime() < cooldownMs) continue;
    if (flag.color !== game.playerColor) continue;

    const moves = Array.isArray(game.moves) ? game.moves.filter((move): move is string => typeof move === "string") : [];
    if (!Number.isInteger(flag.ply) || flag.ply < 0 || flag.ply >= moves.length) continue;
    const chess = new Chess();
    let valid = true;
    for (let ply = 0; ply < flag.ply; ply++) {
      try {
        if (!chess.move(moves[ply])) { valid = false; break; }
      } catch {
        valid = false;
        break;
      }
    }
    if (!valid || chess.turn() !== (game.playerColor === "white" ? "w" : "b")) continue;
    const persistedEval = game.criticalEvals.find((item) => item.ply === flag.ply);
    const tacticalSeed = isTacticalMiss({
      flagType: flag.flagType,
      mateBefore: flag.mateBefore,
      mateAfter: flag.mateAfter,
      bestMoveUci: persistedEval?.bestMoveUci ?? null,
      fenBefore: chess.fen(),
    });

    candidates.push({ flag, fenBefore: chess.fen(), tacticalSeed });
  }
  const topSeverity = [...candidates].sort((a, b) =>
    (severityRank[b.flag.severity] ?? 0) - (severityRank[a.flag.severity] ?? 0) ||
    (b.flag.cpLoss ?? -1) - (a.flag.cpLoss ?? -1)
  )[0];
  // Tactical top severity takes priority. Otherwise preserve the former
  // cpLoss-ranked daily selection order from the original query.
  const selected = topSeverity?.tacticalSeed ? topSeverity : candidates[0];
  if (!selected) return { puzzle: null, trackingAvailable: true, hasFlaggedPositions: playerFlags.length > 0 };
  const { flag, fenBefore, tacticalSeed } = selected;
  const game = flag.game;
  return {
    puzzle: {
      gameId: game.id, ply: flag.ply, fenBefore,
      playerColor: game.playerColor === "black" ? "black" : "white",
      opponentUsername: game.opponentUsername, cpLoss: flag.cpLoss,
      mateBefore: flag.mateBefore, mateAfter: flag.mateAfter, severity: flag.severity,
      tacticalSeed,
    },
    trackingAvailable: true,
    hasFlaggedPositions: playerFlags.length > 0,
  };
}

function isTacticalMiss(input: {
  flagType: string;
  mateBefore: number | null;
  mateAfter: number | null;
  bestMoveUci: string | null;
  fenBefore: string;
}): boolean {
  if (input.mateBefore !== null || input.mateAfter !== null) return true;
  if (input.flagType !== "decision_error" || !input.bestMoveUci) return false;
  try {
    const chess = new Chess(input.fenBefore);
    const move = chess.move({
      from: input.bestMoveUci.slice(0, 2),
      to: input.bestMoveUci.slice(2, 4),
      promotion: input.bestMoveUci.slice(4) || undefined,
    });
    return Boolean(move && (move.isCapture() || chess.isCheck() || move.isPromotion()));
  } catch {
    return false;
  }
}

export { SKIP_RETIRE_THRESHOLD };
