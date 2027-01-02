import { loadEnvConfig } from "@next/env";
import { prisma } from "../lib/prisma";
import { fetchGames, type LichessRawGame } from "../lib/lichess/fetchGames";
import { lichessUserRating } from "../lib/skillmap/rating";

loadEnvConfig(process.cwd());

function createdAt(raw: LichessRawGame): number | null {
  return typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt) ? raw.createdAt : null;
}

async function main() {
  const username = process.env.TEST_LICHESS_USERNAME?.trim();
  if (!username || !/^[A-Za-z0-9_-]{2,30}$/.test(username)) throw new Error("Set TEST_LICHESS_USERNAME to the controlled linked Lichess account.");
  const user = await prisma.user.findFirst({
    where: { OR: [
      { lichessId: { equals: username, mode: "insensitive" } },
      { username: { equals: username, mode: "insensitive" } },
      { chessAccounts: { some: { provider: "lichess", username: { equals: username, mode: "insensitive" } } } },
    ] },
    select: { id: true },
  });
  if (!user) throw new Error("The controlled Lichess account is not linked to a local user.");
  const pending = await prisma.game.findMany({ where: { userId: user.id, source: "lichess", userRatingAtTime: null }, select: { lichessGameId: true } });
  const pendingIds = new Set(pending.map((game) => game.lichessGameId));
  if (pendingIds.size === 0) { console.log("No Lichess game ratings need backfill."); return; }

  const found = new Map<string, number>();
  let until: number | undefined;
  let fetched = 0;
  while (pendingIds.size > found.size) {
    const batch = await fetchGames({ username, max: 300, until });
    fetched += batch.length;
    for (const raw of batch) {
      if (typeof raw.id !== "string" || !pendingIds.has(raw.id)) continue;
      const rating = lichessUserRating(raw, username);
      if (rating !== null) found.set(raw.id, rating);
    }
    if (batch.length < 300) break;
    const timestamps = batch.map(createdAt);
    if (timestamps.some((timestamp) => timestamp === null)) throw new Error("Lichess omitted a game timestamp; stopped rather than skip an archive page.");
    const oldest = Math.min(...timestamps as number[]);
    if (until !== undefined && oldest >= until) throw new Error("Lichess pagination stopped advancing; refusing to loop.");
    until = oldest - 1;
  }

  const updates = [...found].map(([lichessGameId, userRatingAtTime]) => prisma.game.update({
    where: { userId_lichessGameId: { userId: user.id, lichessGameId } },
    data: { userRatingAtTime },
  }));
  await prisma.$transaction(updates);
  console.log(`Backfilled ${found.size} ratings from ${fetched} controlled-account games; ${pendingIds.size - found.size} older games had no rating in the fetched archive.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Rating backfill failed.");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
