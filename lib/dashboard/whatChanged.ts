export type WhatChangedState = "claim" | "inverse" | "insufficient" | "cold_start";

export interface WhatChanged {
  state: WhatChangedState;
  flagType: string;
  label: string;
  priorCount: number;
  recentCount: number;
  windowDays: number;
  sampleGames: number;
  sampleTarget: number;
  recentWindowGames: number;
  priorWindowGames: number;
  recurringPatternCount: number;
  replacementLabel: string | null;
}

export interface WhatChangedWindowCounts {
  totalGames: number;
  recentWindowGames: number;
  priorWindowGames: number;
  behaviorCounts: ReadonlyMap<string, { recent: number; prior: number }>;
}

export const WHAT_CHANGED_WINDOW_DAYS = 14;
export const WHAT_CHANGED_MIN_GAMES_PER_WINDOW = 10;
export const WHAT_CHANGED_MIN_PRIOR_INSTANCES = 3;

const FLAG_TYPE_LABELS: Record<string, string> = {
  decision_error: "decision errors",
  evaluation_cascade: "evaluation cascades",
  collapse: "collapses",
  pattern_repeat: "repeated patterns",
  tilt_cascade: "tilt cascades",
  time_paradox: "time-pressure flags",
};

function labelFor(flagType: string): string {
  return FLAG_TYPE_LABELS[flagType] ?? flagType.replaceAll("_", " ");
}

/** Apply the two-window sample guard to persisted player-flag counts. */
export function deriveWhatChanged(input: WhatChangedWindowCounts): WhatChanged {
  const recurring = [...input.behaviorCounts.entries()]
    .filter(([, bucket]) => bucket.prior + bucket.recent >= WHAT_CHANGED_MIN_PRIOR_INSTANCES)
    .sort((a, b) => (b[1].prior + b[1].recent) - (a[1].prior + a[1].recent));
  const candidate = recurring
    .filter(([, bucket]) => bucket.prior >= WHAT_CHANGED_MIN_PRIOR_INSTANCES && bucket.recent === 0)
    .sort((a, b) => b[1].prior - a[1].prior)[0];
  const sampleGames = Math.min(input.recentWindowGames, input.priorWindowGames);
  const common = {
    flagType: candidate?.[0] ?? recurring[0]?.[0] ?? "",
    label: candidate ? labelFor(candidate[0]) : "recurring patterns",
    priorCount: candidate?.[1].prior ?? 0,
    recentCount: candidate?.[1].recent ?? 0,
    windowDays: WHAT_CHANGED_WINDOW_DAYS,
    sampleGames,
    sampleTarget: WHAT_CHANGED_MIN_GAMES_PER_WINDOW,
    recentWindowGames: input.recentWindowGames,
    priorWindowGames: input.priorWindowGames,
    recurringPatternCount: recurring.length,
    replacementLabel: null,
  };

  if (input.totalGames < WHAT_CHANGED_MIN_GAMES_PER_WINDOW) {
    return { ...common, state: "cold_start", sampleGames: input.totalGames };
  }

  if (input.recentWindowGames < WHAT_CHANGED_MIN_GAMES_PER_WINDOW
    || input.priorWindowGames < WHAT_CHANGED_MIN_GAMES_PER_WINDOW || !candidate) {
    return { ...common, state: "insufficient" };
  }

  const replacement = [...input.behaviorCounts.entries()]
    .filter(([type, bucket]) => type !== candidate[0] && bucket.recent >= WHAT_CHANGED_MIN_PRIOR_INSTANCES)
    .sort((a, b) => b[1].recent - a[1].recent)[0]?.[0];
  if (replacement) {
    return { ...common, state: "inverse", replacementLabel: labelFor(replacement) };
  }
  return { ...common, state: "claim" };
}
