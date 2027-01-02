import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { NODE_DEFINITIONS, computeNodeScores, type NodeId, type SkillMapGame } from "@/lib/skillmap/nodes";

export interface SkillMapKeyframe {
  index: number;
  timestamp: Date;
  rating: number | null;
  nodeScores: Record<NodeId, number | null>;
  nodeSamples: Record<NodeId, { sampleSize: number; guard: number }>;
}

export interface SkillMapTimeline {
  totalGames: number;
  keyframes: SkillMapKeyframe[];
  current: Record<NodeId, number | null>;
  nodeLabels: Record<NodeId, string>;
}

export function selectKeyframeIndices(totalGames: number): number[] {
  if (totalGames <= 0) return [];
  if (totalGames < 10) return Array.from({ length: totalGames }, (_, index) => index);
  return Array.from({ length: 10 }, (_, index) => Math.round(index * (totalGames - 1) / 9));
}

export function buildSkillMapTimeline(games: readonly SkillMapGame[]): SkillMapTimeline {
  const indices = selectKeyframeIndices(games.length);
  const keyframes = indices.map((index) => {
    const window = games.slice(Math.max(0, index - 29), index + 1);
    const scores = computeNodeScores(window);
    const game = games[index];
    return {
      index,
      timestamp: game.lichessCreatedAt ?? game.createdAt,
      rating: game.userRatingAtTime,
      nodeScores: Object.fromEntries(Object.entries(scores).map(([id, value]) => [id, value.score])) as Record<NodeId, number | null>,
      nodeSamples: Object.fromEntries(Object.entries(scores).map(([id, value]) => [id, { sampleSize: value.sampleSize, guard: NODE_DEFINITIONS.find((node) => node.id === id)!.sampleGuard }])) as Record<NodeId, { sampleSize: number; guard: number }>,
    };
  });
  const currentScores = computeNodeScores(games.slice(-30));
  const current = Object.fromEntries(Object.entries(currentScores).map(([id, value]) => [id, value.score])) as Record<NodeId, number | null>;
  return {
    totalGames: games.length,
    keyframes,
    current,
    nodeLabels: Object.fromEntries(NODE_DEFINITIONS.map((node) => [node.id, node.label])) as Record<NodeId, string>,
  };
}

const getCachedGames = unstable_cache(async (userId: string): Promise<SkillMapGame[]> => {
  const rows = await prisma.game.findMany({
    where: { userId },
    orderBy: [{ lichessCreatedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true, opponentUsername: true, result: true, playerColor: true, moves: true, openingName: true, userRatingAtTime: true,
      lichessCreatedAt: true, createdAt: true, clocks: true,
      eval: { select: { source: true, points: true } },
      flags: { select: { ply: true, severity: true, cpLoss: true, mateBefore: true, mateAfter: true, clockRemainingSec: true, color: true } },
      criticalEvals: { select: { ply: true, cpBefore: true, cpAfter: true, mateBefore: true, mateAfter: true, source: true } },
    },
  });
  return rows.map((game) => ({ ...game, result: game.result as SkillMapGame["result"], playerColor: game.playerColor as SkillMapGame["playerColor"] }));
}, ["skillmap-games-v1"], { revalidate: 300 });

export async function getSkillMapTimeline(userId: string): Promise<SkillMapTimeline> {
  return buildSkillMapTimeline(await getCachedGames(userId));
}

export async function getSkillMapGames(userId: string): Promise<SkillMapGame[]> {
  return getCachedGames(userId);
}
