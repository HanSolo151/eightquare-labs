import type { ProFeature } from "@/lib/billing/gate";

export const FREE_DAILY_SPARS = 1;
export const FREE_ARCHIVE_DAYS = 7;

export function isProFeatureAllowed(plan: string, feature: ProFeature): boolean {
  if (feature === "auto_sync") return true;
  return plan === "pro";
}

export function dailySparLimitReached(plan: string, attemptsToday: number): boolean {
  return plan !== "pro" && attemptsToday >= FREE_DAILY_SPARS;
}

export function archiveCutoff(plan: string, now = new Date()): Date | null {
  if (plan === "pro") return null;
  return new Date(now.getTime() - FREE_ARCHIVE_DAYS * 24 * 60 * 60 * 1000);
}

export function shouldLockWhatChanged(plan: string, state: string): boolean {
  return plan !== "pro" && state !== "cold_start";
}
