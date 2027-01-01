import type { SignatureGame } from "./getSignatureGame";

type Ply = SignatureGame["plies"][number];

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Pause before move `ply` plays — driven by the real clock think time,
    scaled by the playback speed multiplier. */
export function signatureMoveDelay(ply: Ply | undefined, speed = 1): number {
  if (!ply) return 1600;
  const thinkSec = ply.thinkMs != null ? ply.thinkMs / 1000 : null;
  const base = thinkSec != null ? clamp(500 + thinkSec * 280, 500, 4600) : 1700;
  return Math.max(240, Math.round((ply.flag ? base + 1700 : base) / speed));
}

/** Piece glide duration — a long think visibly drags the piece across,
    scaled by the playback speed multiplier. */
export function signatureMoveGlide(thinkMs: number | null, speed = 1): number {
  if (thinkMs == null) return 460;
  return Math.max(140, Math.round(clamp(280 + (thinkMs / 1000) * 90, 280, 1400) / speed));
}

/** Flag squares are sticky: once the clock flag drops it stays on the board. */
export function signatureFlagByStep(game: SignatureGame): (string | null)[] {
  const squares: (string | null)[] = [null];
  for (const ply of game.plies) squares.push(ply.flag ? ply.to : squares[squares.length - 1]!);
  return squares;
}
