export interface ChessComFetchOptions {
  username: string;
  max?: number;
  timeClass?: "rapid" | "blitz" | "bullet" | "daily";
}

export type ChessComRawGame = Record<string, unknown>;

export class ChessComFetchError extends Error {
  constructor(public readonly status: number, statusText: string) {
    super(status === 404 ? "Chess.com could not find that profile." : `Chess.com fetch failed: ${status} ${statusText}`);
    this.name = "ChessComFetchError";
  }

  get isNotFound() { return this.status === 404; }
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, { expiresAt: number; games: ChessComRawGame[] }>();
const pending = new Map<string, Promise<ChessComRawGame[]>>();
let requestQueue: Promise<void> = Promise.resolve();

async function requestJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "EightSquareLabs/0.1 (https://github.com/HanSolo151/eightquare-labs)",
    },
  });
  if (!response.ok) throw new ChessComFetchError(response.status, response.statusText);
  return await response.json();
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/**
 * Reads the public Chess.com monthly archives serially, newest first. The
 * public API asks clients to avoid parallel requests; the queue is shared
 * process-wide so multiple visitors do not create a burst of archive calls.
 */
async function fetchRequest(options: ChessComFetchOptions): Promise<ChessComRawGame[]> {
  const username = options.username.trim();
  const max = Math.max(1, Math.min(options.max ?? 50, 200));
  const archivesPayload = record(await requestJson(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`));
  const archives = Array.isArray(archivesPayload?.archives)
    ? archivesPayload.archives.filter((url): url is string => typeof url === "string")
    : [];
  const collected: ChessComRawGame[] = [];

  for (const archiveUrl of archives.reverse()) {
    const archivePayload = record(await requestJson(archiveUrl));
    const monthlyGames = Array.isArray(archivePayload?.games) ? archivePayload.games : [];
    for (const game of monthlyGames.reverse()) {
      if (!record(game)) continue;
      if (options.timeClass && game.time_class !== options.timeClass) continue;
      if (game.rules !== "chess") continue;
      collected.push(game as ChessComRawGame);
      if (collected.length >= max) return collected;
    }
  }
  return collected;
}

export function fetchChessComGames(options: ChessComFetchOptions): Promise<ChessComRawGame[]> {
  const key = JSON.stringify({ username: options.username.trim().toLowerCase(), max: options.max ?? 50, timeClass: options.timeClass ?? null });
  const cached = cache.get(key);
  if (cached?.expiresAt && cached.expiresAt > Date.now()) return Promise.resolve(cached.games);
  const existing = pending.get(key);
  if (existing) return existing;

  const request = requestQueue.then(() => fetchRequest(options));
  requestQueue = request.then(() => undefined, () => undefined);
  pending.set(key, request);
  void request.then((games) => cache.set(key, { games, expiresAt: Date.now() + CACHE_TTL_MS })).finally(() => pending.delete(key));
  return request;
}
