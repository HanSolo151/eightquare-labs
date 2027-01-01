import { Chess } from "chess.js";
import type { EvalPoint, GameEval } from "@/types";
import { normalizeEvalPoint } from "./moveSequence";
import type { ServerEvalResult } from "./stockfishCli";

/**
 * Two-pass evaluation: the bulk sweep runs at the cheap ingest depth, then
 * only positions that could influence a flag decision are re-searched at
 * full depth. A ply is a candidate when it is one of the player's own moves
 * and the shallow eval shows a >= CANDIDATE_CP_LOSS drop or any mate score —
 * wide enough to cover cascade members (50cp bar) and borderline decision
 * flags, narrow enough that only a minority of plies pay the deep search.
 */
export const FLAG_CANDIDATE_DEPTH = 16;
const CANDIDATE_CP_LOSS = 30;

export async function refineFlagCandidateEvals(
  moves: string[],
  gameEval: GameEval,
  playerPlies: ReadonlySet<number>,
  evaluatePosition: (fen: string) => Promise<ServerEvalResult>,
): Promise<GameEval> {
  const points = gameEval.points;
  const candidates = new Set<number>();
  for (const point of points) {
    if (!playerPlies.has(point.ply)) continue;
    const mateInvolved = point.mateBefore !== null || point.mateAfter !== null;
    const cpLoss = point.cpBefore !== null && point.cpAfter !== null
      ? point.cpBefore - point.cpAfter
      : null;
    if (mateInvolved || (cpLoss !== null && cpLoss >= CANDIDATE_CP_LOSS)) {
      candidates.add(point.ply);
    }
  }
  if (candidates.size === 0) return gameEval;

  const chess = new Chess();
  const fenPairs = new Map<number, { before: string; after: string }>();
  for (let ply = 0; ply < moves.length; ply++) {
    const before = chess.fen();
    const move = chess.move(moves[ply]);
    if (!move) throw new Error(`Invalid SAN "${moves[ply]}" at ply ${ply}`);
    if (candidates.has(ply)) fenPairs.set(ply, { before, after: chess.fen() });
  }

  const evalCache = new Map<string, ServerEvalResult>();
  const evalAt = async (fen: string): Promise<ServerEvalResult> => {
    const cached = evalCache.get(fen);
    if (cached) return cached;
    const result = await evaluatePosition(fen);
    evalCache.set(fen, result);
    return result;
  };

  const indexByPly = new Map(points.map((point, index) => [point.ply, index]));
  const refined = points.map((point) => ({ ...point }));
  for (const [ply, fens] of fenPairs) {
    const index = indexByPly.get(ply);
    if (index === undefined) continue;
    const before = await evalAt(fens.before);
    const after = await evalAt(fens.after);
    refined[index] = normalizeEvalPoint(ply, before, after);
  }
  return {
    ...gameEval,
    points: refined as EvalPoint[],
    engineVersion: `${gameEval.engineVersion}+cand${FLAG_CANDIDATE_DEPTH}`,
  };
}
