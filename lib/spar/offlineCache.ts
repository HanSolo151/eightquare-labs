export interface OfflineSparPosition {
  gameId: string;
  ply: number;
  fenBefore: string;
  playerColor: "white" | "black";
  opponentUsername: string;
  playerRating: number | null;
  opponentRating: number | null;
  playedSan: string;
  engineBetterMoveUci: string | null;
  cachedAt: string;
}

const CACHE_NAME = "eightsquare-spar-private-v1";

function cacheUrl(gameId: string, ply: number): string {
  return `${window.location.origin}/__offline_spar__/${encodeURIComponent(gameId)}/${ply}`;
}

/** Keep the current persisted position locally so an open installed spar can continue offline. */
export async function cacheOfflineSparPosition(position: Omit<OfflineSparPosition, "cachedAt">): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const cache = await window.caches.open(CACHE_NAME);
    await cache.put(cacheUrl(position.gameId, position.ply), new Response(JSON.stringify({ ...position, cachedAt: new Date().toISOString() }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    }));
    await cache.put(`${window.location.origin}/__offline_spar__/latest`, new Response(JSON.stringify({ ...position, cachedAt: new Date().toISOString() }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    }));
  } catch {
    // Cache quota or private browsing restrictions must not interrupt a spar.
  }
}

export async function readOfflineSparPosition(gameId: string, ply: number): Promise<OfflineSparPosition | null> {
  if (typeof window === "undefined" || !("caches" in window)) return null;
  try {
    const cache = await window.caches.open(CACHE_NAME);
    const response = await cache.match(cacheUrl(gameId, ply));
    if (!response?.ok) return null;
    return await response.json() as OfflineSparPosition;
  } catch {
    return null;
  }
}

export async function clearOfflineSparCache(): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  await window.caches.delete(CACHE_NAME).catch(() => false);
}
