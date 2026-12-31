import type { EvalPoint } from "@/types";

const MATE_CP = 1000;

function forPlayer(cp: number | null, mate: number | null, moverIsPlayer: boolean): number | null {
  // A mate count of zero only appears after the mating move, so the mover won.
  const value = cp ?? (mate === null ? null : mate >= 0 ? MATE_CP : -MATE_CP);
  return value === null ? null : moverIsPlayer ? value : -value;
}

/**
 * Evaluation of each position in a game from the player's side, in centipawns.
 * Index N is the position after N half-moves, so index 0 is the start.
 */
export function evalCurve(points: readonly EvalPoint[], moveCount: number, playerColor: "white" | "black"): (number | null)[] {
  const byPly = new Map(points.map((point) => [point.ply, point]));
  const moverIsPlayer = (ply: number) => (ply % 2 === 0) === (playerColor === "white");
  return Array.from({ length: moveCount + 1 }, (_, position) => {
    const next = byPly.get(position);
    const before = next ? forPlayer(next.cpBefore, next.mateBefore, moverIsPlayer(position)) : null;
    if (before !== null) return before;
    const previous = byPly.get(position - 1);
    return previous ? forPlayer(previous.cpAfter, previous.mateAfter, moverIsPlayer(position - 1)) : null;
  });
}

/** Squeezes a score into 0–1, where 0.5 is level and 1 is winning for the player. */
export function evalShare(cp: number): number {
  return 1 / (1 + Math.exp(-cp / 260));
}

export function formatPawns(cp: number): string {
  if (Math.abs(cp) >= MATE_CP) return cp > 0 ? "Winning" : "Lost";
  return `${cp > 0 ? "+" : cp < 0 ? "−" : ""}${Math.abs(cp / 100).toFixed(1)}`;
}
