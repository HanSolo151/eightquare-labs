import type { EvalPoint } from "@/types";

// Win/draw/loss probabilities for the classic eval bar.
//
// Stockfish side: centipawns -> expected score via the standard logistic
// (same coefficient lichess uses), then split into W/D/L. The draw share is
// modeled as a decaying function of |eval| — equal positions draw often,
// won positions almost never.
//
// Maia side: the model's logits_value head is a tanh-like expected score in
// [-1, 1] from the side-to-move perspective. It is inverted through the same
// logistic to pseudo-centipawns so both bars share one probability model.

const CP_LOGISTIC = 0.00368208;
const DRAW_MAX = 0.3;
const DRAW_SCALE_CP = 400;
const MATE_CP = 1000;

export interface Wdl {
  white: number;
  draw: number;
  black: number;
}

/** Expected-score logit -> centipawns (inverse of the logistic below). */
function scoreToCp(score: number): number {
  const clamped = Math.max(-0.995, Math.min(0.995, score));
  return Math.log((1 + clamped) / (1 - clamped)) / CP_LOGISTIC;
}

/** White-perspective centipawns -> W/D/L fractions summing to 1. */
export function wdlFromCp(cpWhite: number): Wdl {
  const expected = 2 / (1 + Math.exp(-CP_LOGISTIC * cpWhite)) - 1; // W - L in [-1, 1]
  const draw = DRAW_MAX * Math.exp(-Math.abs(cpWhite) / DRAW_SCALE_CP);
  const white = Math.max(0, (1 - draw + expected) / 2);
  const black = Math.max(0, (1 - draw - expected) / 2);
  const total = white + draw + black;
  return { white: white / total, draw: draw / total, black: black / total };
}

/** Maia logits_value (side-to-move perspective) -> W/D/L fractions. */
export function wdlFromMaiaValue(value: number, sideToMoveWhite: boolean): Wdl {
  const whiteScore = sideToMoveWhite ? value : -value;
  return wdlFromCp(scoreToCp(whiteScore));
}

export interface PositionEval {
  /** Centipawns from White's perspective; null when only mate info exists. */
  cpWhite: number | null;
  /** Signed mate distance from White's perspective: >0 White mates in n, <0 Black mates in |n|. */
  mateWhite: number | null;
}

/** Stored eval point ( mover-relative cpAfter/mateAfter ) -> absolute eval. */
export function positionEvalAtPly(point: EvalPoint | undefined, ply: number): PositionEval {
  if (!point) return { cpWhite: null, mateWhite: null };
  const sign = ply % 2 === 0 ? 1 : -1; // ply even = White moved = mover was White
  if (point.cpAfter !== null && point.mateAfter === null) {
    return { cpWhite: point.cpAfter * sign, mateWhite: null };
  }
  if (point.mateAfter !== null && point.cpAfter === null) {
    return { cpWhite: null, mateWhite: point.mateAfter * sign };
  }
  // Mixed or missing scores: fall back to whichever exists, cp preferred.
  if (point.cpAfter !== null) return { cpWhite: point.cpAfter * sign, mateWhite: null };
  if (point.mateAfter !== null) return { cpWhite: null, mateWhite: point.mateAfter * sign };
  return { cpWhite: null, mateWhite: null };
}

/** Collapse an eval to a single white-perspective centipawn figure for display. */
export function evalToDisplayCp(evalResult: PositionEval): number | null {
  if (evalResult.cpWhite !== null) return evalResult.cpWhite;
  if (evalResult.mateWhite !== null) {
    const distance = Math.max(1, Math.min(99, Math.abs(evalResult.mateWhite)));
    return Math.sign(evalResult.mateWhite) * (MATE_CP - distance * 10);
  }
  return null;
}
