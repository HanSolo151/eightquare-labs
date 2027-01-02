export type SparOutcome = "win" | "draw" | "loss";

export interface PriorSparAttempt {
  outcome: SparOutcome;
  usedAssist: boolean;
  nextReviewAt?: Date | null;
  createdAt?: Date;
}

export function isRetryableSparResult(outcome: SparOutcome, usedAssist: boolean): boolean {
  return outcome === "loss" || usedAssist;
}

const CORRECT_INTERVALS = [7, 14, 30] as const;

/** Return the next delay; every loss or assist resets the position to three days. */
export function nextSparReviewDays(
  outcome: SparOutcome,
  usedAssist: boolean,
  priorAttempts: readonly PriorSparAttempt[],
): number {
  if (outcome === "loss" || usedAssist) return 3;
  if (priorAttempts.length === 0) return 3;
  const latest = priorAttempts[0];
  if (latest.outcome === "loss" || latest.usedAssist) return 7;
  const previousInterval = latest.nextReviewAt && latest.createdAt
    ? Math.round((latest.nextReviewAt.getTime() - latest.createdAt.getTime()) / (24 * 60 * 60 * 1000))
    : 3;
  const currentIndex = previousInterval <= 3 ? -1 : CORRECT_INTERVALS.indexOf(previousInterval as (typeof CORRECT_INTERVALS)[number]);
  return CORRECT_INTERVALS[Math.min(currentIndex + 1, CORRECT_INTERVALS.length - 1)] ?? 7;
}

export function addReviewDays(now: Date, days: number): Date {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}
