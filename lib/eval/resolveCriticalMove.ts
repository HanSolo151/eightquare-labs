import { normalizeEvalPoint } from "@/lib/eval/moveSequence";
import type { EvalPoint } from "@/types";
import type { LichessCloudEval } from "@/lib/lichess/fetchGames";

export type CriticalEvalSource = "lichess_cloud" | "lichess_export" | "server_stockfish";
export interface CriticalEvalResolution { point: EvalPoint; source: CriticalEvalSource }

/** Cloud → complete export point → Stockfish, with injected clients for tests. */
export async function resolveCriticalMove(input: {
  ply: number;
  cloud: () => Promise<{ before: LichessCloudEval | null; after: LichessCloudEval | null }>;
  exported: EvalPoint | null;
  stockfish: () => Promise<{ before: LichessCloudEval; after: LichessCloudEval }>;
}): Promise<CriticalEvalResolution> {
  const cloud = await input.cloud();
  if (cloud.before && cloud.after) {
    return { point: { ...normalizeEvalPoint(input.ply, cloud.before, cloud.after), source: "lichess_cloud" }, source: "lichess_cloud" };
  }
  if (input.exported) return { point: { ...input.exported, source: "lichess_export" }, source: "lichess_export" };
  const fallback = await input.stockfish();
  return { point: { ...normalizeEvalPoint(input.ply, fallback.before, fallback.after), source: "server_stockfish" }, source: "server_stockfish" };
}
