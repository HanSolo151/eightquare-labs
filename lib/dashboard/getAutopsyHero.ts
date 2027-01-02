import "server-only";
import { prisma } from "@/lib/prisma";
import { getGhostMoment, type GhostMoment } from "@/lib/ghost/getGhostMoment";

export interface AutopsyHeroData {
  flagId: string;
  severity: "high" | "medium" | "low";
  explanation: string;
  gameId: string;
  ply: number;
  san: string;
  moveNumber: number;
  cpLoss: number | null;
  moment: GhostMoment;
}

const SEVERITY_RANK = { high: 3, medium: 2, low: 1 } as const;

/** Select the latest loss that still has a player flag to review, then its most severe flag. */
export async function getAutopsyHero(userId: string): Promise<AutopsyHeroData | null> {
  const losses = await prisma.game.findMany({
    where: { userId, result: "loss" },
    orderBy: [{ lichessCreatedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take: 25,
    select: { id: true, playerColor: true },
  });
  if (!losses.length) return null;

  const gameIds = losses.map((game) => game.id);
  const [flags, resolved, solved] = await Promise.all([
    prisma.flaggedMove.findMany({
      where: { gameId: { in: gameIds } },
      select: { id: true, gameId: true, ply: true, moveNumber: true, san: true, color: true, severity: true, explanation: true, cpLoss: true },
    }),
    prisma.resolvedSparPosition.findMany({ where: { userId, gameId: { in: gameIds } }, select: { gameId: true, ply: true } }),
    prisma.dailyPuzzleState.findMany({ where: { userId, gameId: { in: gameIds }, status: "solved" }, select: { gameId: true, ply: true } }),
  ]);
  const resolvedKeys = new Set([...resolved, ...solved].map(({ gameId, ply }) => `${gameId}:${ply}`));
  const byGame = new Map<string, typeof flags>();
  for (const flag of flags) {
    if (resolvedKeys.has(`${flag.gameId}:${flag.ply}`)) continue;
    const list = byGame.get(flag.gameId) ?? [];
    list.push(flag);
    byGame.set(flag.gameId, list);
  }

  for (const game of losses) {
    const candidates = (byGame.get(game.id) ?? []).filter((flag) => flag.color === game.playerColor);
    candidates.sort((a, b) => (SEVERITY_RANK[b.severity as keyof typeof SEVERITY_RANK] ?? 0) - (SEVERITY_RANK[a.severity as keyof typeof SEVERITY_RANK] ?? 0)
      || (b.cpLoss ?? -1) - (a.cpLoss ?? -1));
    const flag = candidates[0];
    if (!flag) continue;
    const moment = await getGhostMoment(userId, game.id, flag.ply);
    if (!moment) continue;
    return {
      flagId: flag.id,
      severity: flag.severity === "high" || flag.severity === "medium" ? flag.severity : "low",
      explanation: flag.explanation,
      gameId: game.id,
      ply: flag.ply,
      san: flag.san,
      moveNumber: flag.moveNumber,
      cpLoss: flag.cpLoss,
      moment,
    };
  }
  return null;
}
