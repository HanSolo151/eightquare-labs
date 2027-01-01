import { Chess } from "chess.js";
import { prisma } from "@/lib/prisma";

export interface SignatureGamePly {
  san: string;
  from: string;
  to: string;
  promotion: string | null;
  fen: string;
  isPlayerMove: boolean;
  /** Milliseconds spent on the clock for this ply, null when clocks are missing. */
  thinkMs: number | null;
  /** Flagged-move data when this ply is one of the player's flags. */
  flag: { cpLoss: number | null; severity: string } | null;
  /** Eval after the move, centipawns from the player's POV. Null when mate/unresolved. */
  evalCp: number | null;
}

export interface SignatureGame {
  gameId: string;
  startFen: string;
  opponentUsername: string;
  openingName: string | null;
  playerColor: "white" | "black";
  opponentColor: "white" | "black";
  result: "win" | "loss" | "draw";
  playerRating: number | null;
  opponentRating: number | null;
  speed: string | null;
  clockInitialSec: number | null;
  clockIncrementSec: number | null;
  plies: SignatureGamePly[];
  /** Side whose king topples at the end — the loser on decisive results. */
  toppled: "white" | "black" | null;
  dramaScore: number;
}

interface FlagRow {
  ply: number;
  color: string;
  cpLoss: number | null;
  severity: string;
}

/** Rough "how cinematic is this game" score from persisted flags alone. */
function flagDrama(game: { playerColor: string; flags: FlagRow[] }): number {
  const own = game.flags.filter((flag) => flag.color === game.playerColor);
  const cp = own.reduce((sum, flag) => sum + (flag.cpLoss ?? 250), 0);
  return cp + own.length * 60;
}

/**
 * Picks the player's most dramatic evaluated game and returns everything the
 * 3D signature-game render needs: per-ply FENs, clock think times, flag
 * markers and player-perspective evals.
 */
export async function getSignatureGame(userId: string): Promise<SignatureGame | null> {
  const candidates = await prisma.game.findMany({
    where: { userId, eval: { isNot: null } },
    orderBy: { lichessCreatedAt: "desc" },
    take: 30,
    select: {
      id: true,
      result: true,
      playerColor: true,
      flags: { select: { ply: true, color: true, cpLoss: true, severity: true } },
    },
  });
  if (candidates.length === 0) return null;

  const shortlist = [...candidates]
    .sort((a, b) => flagDrama(b) - flagDrama(a))
    .slice(0, 6)
    .map((game) => game.id);

  const games = await prisma.game.findMany({
    where: { id: { in: shortlist }, userId },
    select: {
      id: true,
      moves: true,
      clocks: true,
      clockInitialSec: true,
      clockIncrementSec: true,
      playerColor: true,
      result: true,
      playerRating: true,
      opponentRating: true,
      opponentUsername: true,
      openingName: true,
      speed: true,
      flags: { select: { ply: true, color: true, cpLoss: true, severity: true } },
      eval: { select: { points: true } },
    },
  });
  // Game has no opponentColor column — derive it from playerColor instead.
  const enriched = games.map((game) => ({ ...game, opponentColor: game.playerColor === "white" ? "black" : "white" }));

  let best: { game: (typeof enriched)[number]; drama: number } | null = null;
  for (const game of enriched) {
    const moves = Array.isArray(game.moves) ? game.moves.filter((move): move is string => typeof move === "string") : [];
    if (moves.length < 8 || !game.eval) continue;

    const points = Array.isArray(game.eval.points) ? game.eval.points : [];
    const playerIsWhite = game.playerColor === "white";
    // Eval swing in the player's favour — comebacks score highest.
    let low = Infinity;
    let high = -Infinity;
    for (const point of points) {
      const cp = point && typeof point === "object" ? (point as { cpAfter?: unknown }).cpAfter : null;
      if (typeof cp !== "number" || !Number.isFinite(cp)) continue;
      // cpAfter is mover-perspective; flip when the opponent moved.
      const ply = (point as { ply?: unknown }).ply;
      const moverIsPlayer = typeof ply === "number" && (ply % 2 === 0) === playerIsWhite;
      const pov = moverIsPlayer ? cp : -cp;
      low = Math.min(low, pov);
      high = Math.max(high, pov);
    }
    const swing = Number.isFinite(low) && Number.isFinite(high) ? (high - low) / 100 : 0;
    const drama = flagDrama(game) + swing * 30 + (game.result === "win" ? 40 : 0);
    if (!best || drama > best.drama) best = { game, drama };
  }
  if (!best) return null;

  const game = best.game;
  const playerColor = game.playerColor === "black" ? "black" : "white";
  const opponentColor = playerColor === "white" ? "black" : "white";
  const moves = (game.moves as unknown[]).filter((move): move is string => typeof move === "string");
  const clocks = Array.isArray(game.clocks) ? (game.clocks as unknown[]).filter((c): c is number => typeof c === "number") : null;
  const incrementCs = game.clockIncrementSec != null ? game.clockIncrementSec * 100 : 0;
  const initialCs = game.clockInitialSec != null ? game.clockInitialSec * 100 : null;
  const flagByPly = new Map(
    game.flags.filter((flag) => flag.color === playerColor).map((flag) => [flag.ply, flag]),
  );
  const points = Array.isArray(game.eval?.points) ? game.eval.points : [];
  const evalByPly = new Map<number, { cpAfter: number | null; moverIsPlayer: boolean }>();
  for (const point of points) {
    if (!point || typeof point !== "object") continue;
    const ply = (point as { ply?: unknown }).ply;
    const cpAfter = (point as { cpAfter?: unknown }).cpAfter;
    if (typeof ply !== "number") continue;
    const moverIsPlayer = (ply % 2 === 0) === (playerColor === "white");
    evalByPly.set(ply, { cpAfter: typeof cpAfter === "number" && Number.isFinite(cpAfter) ? cpAfter : null, moverIsPlayer });
  }

  const chess = new Chess();
  const plies: SignatureGamePly[] = [];
  for (let ply = 0; ply < moves.length; ply++) {
    let move;
    try {
      move = chess.move(moves[ply]);
    } catch {
      break;
    }
    if (!move) break;
    const san = move.san;
    const from = move.from;
    const to = move.to;
    const promotion = move.promotion ?? null;
    const fen = chess.fen();
    const isPlayerMove = (ply % 2 === 0) === (playerColor === "white");

    let thinkMs: number | null = null;
    if (clocks && clocks.length > ply && clocks[ply] != null) {
      const before = ply === 0 ? (initialCs ?? clocks[ply] + incrementCs) : clocks[ply - 1];
      const spent = before - clocks[ply]! + incrementCs;
      thinkMs = Math.max(0, Math.min(spent, 600_000));
    }

    const flag = flagByPly.get(ply);
    const evalPoint = evalByPly.get(ply);
    const evalCp = evalPoint?.cpAfter != null
      ? Math.round(evalPoint.moverIsPlayer ? evalPoint.cpAfter : -evalPoint.cpAfter)
      : null;

    plies.push({
      san, from, to, promotion, fen, isPlayerMove, thinkMs,
      flag: flag ? { cpLoss: flag.cpLoss, severity: flag.severity } : null,
      evalCp,
    });
  }
  if (plies.length < 8) return null;

  const decisive = game.result === "win" || game.result === "loss";
  return {
    gameId: game.id,
    startFen: new Chess().fen(),
    opponentUsername: game.opponentUsername,
    openingName: game.openingName,
    playerColor,
    opponentColor,
    result: game.result === "win" ? "win" : game.result === "loss" ? "loss" : "draw",
    playerRating: game.playerRating,
    opponentRating: game.opponentRating,
    speed: game.speed,
    clockInitialSec: game.clockInitialSec,
    clockIncrementSec: game.clockIncrementSec,
    plies,
    toppled: decisive ? (game.result === "win" ? opponentColor : playerColor) : null,
    dramaScore: Math.round(best.drama),
  };
}
