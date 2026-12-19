import { parsePgn } from "@/lib/chesscom/parsePgn";
import type { ParsedGame } from "@/types";

export async function fetchChessComGames(username: string, max = 50, before?: string): Promise<{ games: ParsedGame[]; nextCursor: string | null }> {
  const profile = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`, { cache: "no-store" });
  if (!profile.ok) throw new Error(`Chess.com profile lookup failed (${profile.status})`);
  const body = await profile.json() as { archives?: string[] };
  const allArchives = body.archives ?? [];
  const endIndex = before ? allArchives.findIndex((url) => url.endsWith(`/${before.slice(0, 4)}/${before.slice(4)}`)) : allArchives.length;
  const startIndex = Math.max(0, endIndex < 0 ? allArchives.length - 1 : endIndex);
  const archives = allArchives.slice(Math.max(0, startIndex - 2), startIndex + 1).reverse();
  const games: ParsedGame[] = [];
  for (const url of archives) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) continue;
    const data = await response.json() as { games?: Array<Record<string, unknown>> };
    for (const item of (data.games ?? []).reverse()) {
      const parsed = parsePgn(item, username);
      if (parsed) games.push({ ...parsed, id: `chesscom:${parsed.id}` });
    }
    if (games.length >= max) break;
  }
  const nextCursor = startIndex > 0 ? (() => { const match = allArchives[startIndex - 1].match(/\/(\d{4})\/(\d{2})$/); return match ? `${match[1]}${match[2]}` : null; })() : null;
  return { games: games.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)).slice(0, max), nextCursor };
}
