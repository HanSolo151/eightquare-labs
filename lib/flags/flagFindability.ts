// Attaches rating-level findability to freshly computed flags: for each
// decision_error, Maia (the human-game model conditioned on the players'
// ratings) ranks the engine's preferred move among all legal moves. A rank-1
// result means a typical player at that level finds it; a deep rank means it
// is an engine resource. Stored on the flag so review UI needs no compute.

import { Chess } from "chess.js";
import { maiaMoveProbabilities } from "@/lib/maia/serverInfer";
import type { EvalPoint, FlaggedMove, GameEval } from "@/types";

export interface FlagFindability {
  rank: number | null;
  probability: number;
  model: string;
}

const MAX_FINDABILITY_FLAGS = 10;

export async function annotateFlagFindability(
  flags: FlaggedMove[],
  moves: string[],
  gameEval: GameEval,
  playerColor: "white" | "black",
  playerRating: number | null,
  opponentRating: number | null,
): Promise<void> {
  const targets = flags.filter(
    (flag) => flag.flagType === "decision_error" && flag.color === playerColor,
  ).slice(0, MAX_FINDABILITY_FLAGS);
  if (targets.length === 0) return;

  const bestMoveByPly = new Map<number, string>();
  for (const point of gameEval.points as EvalPoint[]) {
    if (typeof point.bestMoveUci === "string") bestMoveByPly.set(point.ply, point.bestMoveUci);
  }

  const wantedPlies = new Set(targets.map((flag) => flag.ply).filter((ply) => bestMoveByPly.has(ply)));
  if (wantedPlies.size === 0) return;

  // Replay once, recording the FEN before each flagged move (position after
  // `ply` half-moves have been played).
  const fenByPly = new Map<number, string>();
  const chess = new Chess();
  const maxPly = Math.min(Math.max(...wantedPlies), moves.length - 1);
  for (let index = 0; index <= maxPly; index++) {
    if (wantedPlies.has(index)) fenByPly.set(index, chess.fen());
    try {
      chess.move(moves[index]);
    } catch {
      break;
    }
  }

  for (const flag of targets) {
    const fen = fenByPly.get(flag.ply);
    const bestUci = bestMoveByPly.get(flag.ply);
    if (!fen || !bestUci) continue;
    try {
      const probabilities = await maiaMoveProbabilities(fen, playerRating, opponentRating);
      const index = probabilities.findIndex((move) => move.uci === bestUci);
      if (index < 0) continue;
      flag.findability = {
        rank: index + 1,
        probability: probabilities[index].probability,
        model: "maia2_rapid",
      };
    } catch {
      // Maia unavailable for this position — the flag simply has no badge.
    }
  }
}
