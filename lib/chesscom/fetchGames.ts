import { get } from "node:https";
import { parsePgn } from "@/lib/chesscom/parsePgn";
import type { ParsedGame } from "@/types";

// api.chess.com sits behind Cloudflare, which fingerprints TLS clients:
// undici/fetch gets a 403 challenge while a plain https.get passes. Keep the
// request minimal — extra browser-ish headers on fetch made it worse.
const CHESSCOM_HEADERS = {
  "User-Agent": "EightSquareLabs/1.0 (game import)",
  Accept: "application/json",
};

function httpsGetJson(url: string): Promise<{ status: number; contentType: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = get(url, { headers: CHESSCOM_HEADERS }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () =>
        resolve({
          status: res.statusCode ?? 0,
          contentType: res.headers["content-type"] ?? "",
          body: Buffer.concat(chunks).toString("utf8"),
        }),
      );
    });
    req.on("error", reject);
    req.setTimeout(15_000, () => req.destroy(new Error("Chess.com API timed out")));
  });
}

async function fetchJson(url: string): Promise<unknown> {
  // Cloudflare's challenge is probabilistic — retry a few times before giving up.
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 400 * attempt));
    try {
      const { status, contentType, body } = await httpsGetJson(url);
      if (status >= 200 && status < 300 && contentType.includes("json")) return JSON.parse(body);
      lastError = new Error(`Chess.com API request failed (${status})`);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }
  throw lastError;
}

export async function fetchChessComGames(username: string, max = 50, before?: string): Promise<{ games: ParsedGame[]; nextCursor: string | null }> {
  const body = await fetchJson(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`) as { archives?: string[] };
  const allArchives = body.archives ?? [];
  // The cursor names the next archive month to fetch; the window covers it
  // plus the two older months behind it. Every fetched archive is returned
  // whole — months are atomic (a single month can exceed `max`), so the
  // cursor always points at the first month not yet fully stored.
  const cursorIdx = before
    ? allArchives.findIndex((url) => url.endsWith(`/${before.slice(0, 4)}/${before.slice(4)}`))
    : allArchives.length;
  const endExclusive = Math.min(allArchives.length, (cursorIdx < 0 ? allArchives.length : cursorIdx) + 1);
  const start = Math.max(0, endExclusive - 3);
  const archives = allArchives.slice(start, endExclusive).reverse();
  const games: ParsedGame[] = [];
  let oldestFetchedIdx = -1;
  for (let i = 0; i < archives.length; i++) {
    // Throw rather than skip: the sync cursor advances past fetched months, so
    // silently dropping a failed archive would lose those games permanently.
    const url = archives[i];
    const data = await fetchJson(url) as { games?: Array<Record<string, unknown>> };
    oldestFetchedIdx = start + (archives.length - 1 - i);
    for (const item of (data.games ?? []).reverse()) {
      const parsed = parsePgn(item, username);
      if (parsed) games.push({ ...parsed, id: `chesscom:${parsed.id}` });
    }
    if (games.length >= max) break;
  }
  const boundary = oldestFetchedIdx > 0 ? allArchives[oldestFetchedIdx - 1].match(/\/(\d{4})\/(\d{2})$/) : null;
  const nextCursor = boundary ? `${boundary[1]}${boundary[2]}` : null;
  return { games: games.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)), nextCursor };
}
