import { prisma } from "@/lib/prisma";
import { gameSourceWhere, type SourceFilter } from "@/lib/dashboard/sourceFilter";

export interface DueSparRetest {
  gameId: string;
  ply: number;
  dueAt: string;
  summary: string;
}

/** Earlier schedule rows are cleared whenever an attempt reschedules a position. */
export async function getDueSparRetests(userId: string, limit = 5, source: SourceFilter = "all"): Promise<DueSparRetest[]> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true } });
  if (user?.plan !== "pro") return [];
  const rows = await prisma.sparAttempt.findMany({
    where: {
      userId,
      nextReviewAt: { lte: new Date() },
      game: gameSourceWhere(source),
    },
    orderBy: [{ nextReviewAt: "asc" }, { createdAt: "desc" }],
    take: limit,
    select: {
      gameId: true,
      ply: true,
      nextReviewAt: true,
      game: { select: { opponentUsername: true } },
    },
  });
  return rows.map((row) => ({
    gameId: row.gameId,
    ply: row.ply,
    dueAt: row.nextReviewAt!.toISOString(),
    summary: `Move ${Math.floor(row.ply / 2) + 1}, vs. ${row.game.opponentUsername}`,
  }));
}
