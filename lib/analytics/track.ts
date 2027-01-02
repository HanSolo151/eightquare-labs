import "server-only";
import { Prisma } from "@prisma/client";
import { isDemoMode } from "@/lib/demo/mode";
import { prisma } from "@/lib/prisma";

export type AnalyticsEventProperties = {
  "anonymous_diagnosis.run": { username: string; signalTypes: string[]; gameCount: number };
  "auth.claimed": { tokenPresent: boolean; provider: "google" | "email" };
  "sync.completed": { gamesFetched: number; lossesTagged: number; durationMs: number };
  "autopsy.viewed": { flagId: string; severity: string; gameId: string };
  "ghost.opened": { gameId: string; ply: number };
  "spar.started": { positionId: string; sourceFlagId?: string };
  "daily_puzzle.started": { gameId: string; ply: number };
  "spar.hint_used": { positionId: string };
  "spar.resolved": { positionId: string; outcome: "correct" | "incorrect" | "hint" };
  "spar.retry.scheduled": { positionId: string; nextReviewAt: string };
  "whatchanged.viewed": { state: "claim" | "inverse" | "insufficient" | "cold_start" };
  "share.png_downloaded": { artifactType: "moment" | "signature" | "style_match" | "antysignature" | "autopsy" };
  "return.day7": { daysSinceFirstVisit: number };
  "mistake.named": { freeText: string; context: "autopsy" | "spar" };
  "mistake.named.category": { category: "opening" | "tactics" | "time_scramble" | "endgame_conversion" | "calculation"; context: "autopsy" | "spar" };
  "mistake.named.freetext": { freeText: string; context: "autopsy" | "spar" };
  "mistake.skipped": { context: "autopsy" | "spar" };
};

/**
 * Record a compact product-loop event. Analytics must never break the user
 * action being measured, so database failures are reported and swallowed.
 * Demo mode is intentionally ephemeral and does not write analytics rows.
 */
export async function track<K extends keyof AnalyticsEventProperties>(
  event: K,
  properties: AnalyticsEventProperties[K],
  userId?: string,
): Promise<boolean> {
  if (isDemoMode) return false;

  try {
    await prisma.analyticsEvent.create({
      data: {
        event,
        userId: userId || null,
        properties: properties as Prisma.InputJsonValue,
      },
    });
    return true;
  } catch (error) {
    console.error("Analytics event could not be recorded:", event, error);
    return false;
  }
}

