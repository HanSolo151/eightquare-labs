import type { EvalPoint } from "@/types";

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function score(value: unknown): { cp: number | null; mate: number | null; depth: number } | null {
  const item = record(value);
  if (!item) return null;
  const cp = typeof item.eval === "number" && Number.isFinite(item.eval) ? item.eval : null;
  const mate = typeof item.mate === "number" && Number.isFinite(item.mate) ? item.mate : null;
  if ((cp === null) === (mate === null)) return null;
  return { cp, mate, depth: typeof item.depth === "number" && Number.isFinite(item.depth) ? item.depth : 0 };
}

/**
 * Lichess export analysis is one annotation per ply, with scores in White's
 * perspective. The annotation after move N and the prior ply annotation form
 * the before/after pair for move N; move zero has no archived initial score.
 * Sparse positions are left to cloud eval or the critical Stockfish fallback.
 */
export function parseLichessExportPointAtPly(analysis: unknown, ply: number, moveCount: number): EvalPoint | null {
  if (!Array.isArray(analysis) || !Number.isInteger(ply) || ply < 1 || ply >= moveCount || analysis.length < ply + 1) return null;
  const before = score(analysis[ply - 1]);
  const after = score(analysis[ply]);
  if (!before || !after) return null;
  const sign = ply % 2 === 0 ? 1 : -1;
  const best = record(analysis[ply - 1])?.best;
  return {
    ply,
    cpBefore: before.cp === null ? null : before.cp * sign,
    cpAfter: after.cp === null ? null : after.cp * sign,
    mateBefore: before.mate === null ? null : before.mate * sign,
    mateAfter: after.mate === null ? null : after.mate * sign,
    depth: Math.min(before.depth, after.depth),
    bestMoveUci: typeof best === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(best) ? best : null,
    source: "lichess_export",
  };
}
