import { prisma } from "@/lib/prisma";
import { buildBiasData, type BiasData } from "@/lib/bias/getBiasData";
import { getOpponentSquareBias } from "./getOpponentSquareBias";
import { getOpeningsData } from "@/lib/openings/getOpeningsData";
import { getEffectiveRatingSignal } from "@/lib/opponent/effectiveRating";
import { findWorstFlaggedMove } from "@/lib/flags/findWorstFlaggedMove";
import { gameSourceWhere, type SourceFilter } from "@/lib/dashboard/sourceFilter";

export interface RivalryDetail {
  opponentUsername: string;
  wins: number;
  losses: number;
  draws: number;
  streak: { result: "win" | "loss" | "draw"; count: number } | null;
  /** Cumulative score percentage after each game, oldest to newest. */
  arc: number[];
  recentForm: { wins: number; losses: number; draws: number };
  heatmap: BiasData;
  openings: Awaited<ReturnType<typeof getOpeningsData>>;
  dangerMove: Awaited<ReturnType<typeof findWorstFlaggedMove>>;
  effectiveRatingFires: boolean;
}

export async function getRivalryDetail(userId: string, opponentUsername: string, source: SourceFilter = "all"): Promise<RivalryDetail | null> {
  const sourceWhere = gameSourceWhere(source);
  const games = await prisma.game.findMany({
    where: { userId, ...sourceWhere, opponentUsername: { equals: opponentUsername, mode: "insensitive" } },
    orderBy: [{ lichessCreatedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    select: { result: true },
  });
  if (!games.length) return null;
  const totals = { wins: 0, losses: 0, draws: 0 };
  for (const game of games) {
    if (game.result === "win") totals.wins++;
    else if (game.result === "loss") totals.losses++;
    else totals.draws++;
  }
  const firstResult = games[0].result;
  const streakResult = firstResult === "win" || firstResult === "loss" ? firstResult : "draw";
  let streakCount = 0;
  for (const game of games) {
    if (game.result !== streakResult) break;
    streakCount++;
  }

  // games arrive newest-first; the arc reads oldest-to-newest.
  const chronological = [...games].reverse();
  let points = 0;
  const arc = chronological.map((game, index) => {
    points += game.result === "win" ? 1 : game.result === "draw" ? 0.5 : 0;
    return Math.round((points / (index + 1)) * 100);
  });
  const recent = chronological.slice(-6);
  const recentForm = {
    wins: recent.filter((game) => game.result === "win").length,
    losses: recent.filter((game) => game.result === "loss").length,
    draws: recent.filter((game) => game.result !== "win" && game.result !== "loss").length,
  };

  const [{ squareBias, sampleSize }, openings, effectiveRating, dangerMove] = await Promise.all([
    getOpponentSquareBias(userId, opponentUsername, source),
    getOpeningsData(userId, opponentUsername, source),
    getEffectiveRatingSignal(userId, opponentUsername, source),
    findWorstFlaggedMove({ userId, ...sourceWhere, opponentUsername: { equals: opponentUsername, mode: "insensitive" } }),
  ]);
  return {
    opponentUsername,
    ...totals,
    streak: { result: streakResult, count: streakCount },
    arc,
    recentForm,
    heatmap: buildBiasData(squareBias, sampleSize, { blunderDensityOnly: true }),
    openings,
    dangerMove,
    effectiveRatingFires: effectiveRating.fires,
  };
}
