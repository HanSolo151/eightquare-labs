import { fetchGames, type LichessRawGame } from "@/lib/lichess/fetchGames";
import {
  computeCheapSignals,
  normalizeLichessGames,
  selectDiagnosisInsight,
  type DiagnosisInsight,
} from "@/lib/diagnosis/cheapSignals";

export interface RecomputedDiagnosis {
  username: string;
  gameCount: number;
  signals: DiagnosisInsight[];
  insight: DiagnosisInsight | undefined;
  signalTypes: DiagnosisInsight["type"][];
}

/** Shared server-side canonical diagnosis calculation for claim and sync consumers. */
export function recomputeDiagnosisFromGames(username: string, rawGames: LichessRawGame[]): RecomputedDiagnosis {
  const normalized = normalizeLichessGames(rawGames, username);
  const signals = computeCheapSignals(normalized);
  return {
    username: username.trim(),
    gameCount: normalized.length,
    signals,
    insight: selectDiagnosisInsight(signals),
    signalTypes: signals.filter((signal) => signal.confidence === "high").map((signal) => signal.type),
  };
}

export async function recomputeDiagnosis(username: string): Promise<RecomputedDiagnosis> {
  const rawGames = await fetchGames({ username, max: 50 });
  return recomputeDiagnosisFromGames(username, rawGames);
}
