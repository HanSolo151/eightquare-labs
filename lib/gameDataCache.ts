import type { ParsedGame, FlaggedMove } from "@/types";

export interface GameData {
  games: ParsedGame[];
  flagged: FlaggedMove[];
  warnings: string[];
  // Game ids the signed-in user has a persisted GameEval for (Step 4's
  // /api/games overlay). Drives both the game selector's checkmark and,
  // as of Step 5's client integration, which games GamePanel skips
  // re-evaluating client-side in favor of the persisted `flagged` rows.
  evaluatedGameIds: string[];
}

interface CachedGameData extends GameData {
  cacheVersion: number;
  fetchedAt: number;
}

/**
 * Caches the full /api/games response per-username, same try/catch +
 * SSR-safe pattern as opponentCache.ts (Step 8) and dismissals.ts (Step 6).
 *
 * TTL is 1 hour, NOT 24 like opponentCache.ts — an opponent's last-20-games
 * history barely shifts day to day, but the user's OWN game list can change
 * within the same session if they're actively playing. 1 hour is the
 * compromise between "skip the intake fetch" and "don't silently hide a
 * game you just finished for a full day."
 *
 * Cache is replaced wholesale on every fresh fetch, never merged — merging
 * flagged-move identity (gameId:ply) across pipeline re-runs risks subtle
 * staleness bugs if the extraction/flagging logic ever changes, and isn't
 * worth the complexity for v1.
 */

const TTL_MS = 60 * 60 * 1000; // 1 hour
const CACHE_VERSION = 2; // invalidate entries calculated without Lichess clock increments

function cacheKey(username: string, provider = "lichess"): string {
  return `game-data:${provider}:${username}`;
}

export function loadCachedGameData(username: string, provider = "lichess"): CachedGameData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(cacheKey(username, provider));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedGameData;
    if (!parsed || parsed.cacheVersion !== CACHE_VERSION || typeof parsed.fetchedAt !== "number") return null;
    return parsed; // caller decides whether it's stale (see isStale below) — we don't drop it here, since "stale but show it anyway with a Refresh option" is a valid use
  } catch {
    return null;
  }
}

export function isStale(cached: Pick<CachedGameData, "fetchedAt">): boolean {
  return Date.now() - cached.fetchedAt > TTL_MS;
}

export function saveCachedGameData(username: string, data: GameData, provider = "lichess"): void {
  if (typeof window === "undefined") return;
  try {
    const toStore: CachedGameData = { ...data, cacheVersion: CACHE_VERSION, fetchedAt: Date.now() };
    window.localStorage.setItem(cacheKey(username, provider), JSON.stringify(toStore));
  } catch {
    // storage full/disabled — silently skip, matches every other cache
  }
}
