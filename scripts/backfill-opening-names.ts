/**
 * Backfills Game.openingName for rows synced before opening classification
 * existed (Chess.com PGNs carry ECO but no Opening tag; some Lichess/PGN
 * imports lack both). Replays each game's moves through the opening book;
 * falls back to the canonical ECO name when the line isn't in the book.
 * Updates are grouped by resolved name — one UPDATE per distinct opening.
 *
 * Run: npx tsx scripts/backfill-opening-names.ts [--dry-run]
 */
import { prisma } from "../lib/prisma";
import { classifyOpening, movesToUci, openingNameForEco } from "../lib/openings/classify";

const DRY_RUN = process.argv.includes("--dry-run");
const BATCH = 500;

async function main() {
  const byName = new Map<string, string[]>();
  let scanned = 0;
  let unclassified = 0;
  let cursor: string | undefined;

  for (;;) {
    const games = await prisma.game.findMany({
      where: { openingName: null },
      select: { id: true, moves: true, openingEco: true },
      orderBy: { id: "asc" },
      take: BATCH,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    if (games.length === 0) break;
    cursor = games[games.length - 1].id;

    for (const game of games) {
      scanned++;
      const moves = Array.isArray(game.moves) ? game.moves.filter((m): m is string => typeof m === "string") : [];
      const uci = movesToUci(moves);
      const openingName = (uci ? classifyOpening(uci) : null) ?? openingNameForEco(game.openingEco);
      if (!openingName) { unclassified++; continue; }
      const ids = byName.get(openingName) ?? [];
      ids.push(game.id);
      byName.set(openingName, ids);
    }
    console.log(`scanned=${scanned} named=${scanned - unclassified} groups=${byName.size}`);
  }

  if (DRY_RUN) {
    console.log(`dry run: ${scanned} games, ${byName.size} distinct names, ${unclassified} unclassified`);
    await prisma.$disconnect();
    return;
  }

  let updated = 0;
  for (const [openingName, ids] of byName) {
    const result = await prisma.game.updateMany({
      where: { id: { in: ids }, openingName: null },
      data: { openingName },
    });
    updated += result.count;
  }
  console.log(`updated=${updated} unclassified=${unclassified}`);
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
