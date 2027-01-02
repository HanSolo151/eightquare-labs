import { connection, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getDailyPuzzle } from "@/lib/puzzle/getDailyPuzzle";
import { getJourneyEvents } from "@/lib/dashboard/getJourneyEvents";
import { getAutopsyHero } from "@/lib/dashboard/getAutopsyHero";
import { getWhatChanged } from "@/lib/dashboard/getSignatureSignals";
import { track } from "@/lib/analytics/track";

function startOfUtcWeek(now: Date): Date {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const daysSinceMonday = (start.getUTCDay() + 6) % 7;
  start.setUTCDate(start.getUTCDate() - daysSinceMonday);
  return start;
}

function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function streakDays(resolvedDays: Set<string>, now: Date): number {
  const cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  // A streak is still alive if today has no rep yet but yesterday did.
  if (!resolvedDays.has(utcDayKey(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);
  let streak = 0;
  while (resolvedDays.has(utcDayKey(cursor))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export async function GET() {
  await connection();
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const weekStart = startOfUtcWeek(new Date());
  try {
    const now = new Date();
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
    if (user && now.getTime() >= user.createdAt.getTime() + 7 * 24 * 60 * 60 * 1000) {
      const claimed = await prisma.user.updateMany({
        where: { id: userId, day7RetentionTrackedAt: null },
        data: { day7RetentionTrackedAt: now, lastActiveAt: now },
      });
      if (claimed.count === 1) {
        await track("return.day7", { daysSinceFirstVisit: Math.floor((now.getTime() - user.createdAt.getTime()) / (24 * 60 * 60 * 1000)) }, userId);
      }
    } else {
      await prisma.user.update({ where: { id: userId }, data: { lastActiveAt: now } });
    }
    const [sparResolutions, solvedPuzzles, recentGames, totalGames, evaluatedGames, pendingEvaluationJobs, journeyEvents, autopsyHero, whatChanged, accountPlan] = await Promise.all([
      prisma.resolvedSparPosition.findMany({
        where: { userId },
        select: { gameId: true, ply: true, resolvedAt: true },
      }),
      prisma.dailyPuzzleState.findMany({
        where: { userId, status: "solved" },
        select: { gameId: true, ply: true, solvedAt: true },
      }),
      prisma.game.findMany({
        where: { userId },
        orderBy: [{ lichessCreatedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
        take: 5,
        select: { id: true, opponentUsername: true, result: true, openingName: true, lichessCreatedAt: true },
      }),
      prisma.game.count({ where: { userId } }),
      prisma.game.count({ where: { userId, eval: { isNot: null } } }),
      prisma.vanityEvaluationJob.count({ where: { userId, status: { in: ["queued", "processing"] } } }),
      getJourneyEvents(userId).catch((error: unknown) => {
        console.error("Journey events failed:", error);
        return [];
      }),
      getAutopsyHero(userId),
      getWhatChanged(userId),
      prisma.user.findUnique({ where: { id: userId }, select: { plan: true } }),
    ]);
    const visibleWhatChanged = accountPlan?.plan === "pro" || whatChanged.state === "cold_start" ? whatChanged : null;

    const resolvedThisWeek = new Set<string>();
    for (const resolution of sparResolutions) {
      if (resolution.resolvedAt >= weekStart) resolvedThisWeek.add(`${resolution.gameId}:${resolution.ply}`);
    }

    const puzzleGameIds = [...new Set(solvedPuzzles.map((puzzle) => puzzle.gameId))];
    let puzzleGames: Array<{ id: string }> = [];
    let ownedPuzzleGameIds = new Set<string>();
    if (puzzleGameIds.length > 0) {
      puzzleGames = await prisma.game.findMany({
        where: { id: { in: puzzleGameIds }, userId },
        select: { id: true },
      });
      ownedPuzzleGameIds = new Set(puzzleGames.map((game) => game.id));
      for (const puzzle of solvedPuzzles) {
        if (ownedPuzzleGameIds.has(puzzle.gameId) && puzzle.solvedAt && puzzle.solvedAt >= weekStart) {
          resolvedThisWeek.add(`${puzzle.gameId}:${puzzle.ply}`);
        }
      }
    }

    const resolvedKeys = new Set<string>();
    const resolvedTimestamps: Date[] = [];
    for (const resolution of sparResolutions) {
      resolvedKeys.add(`${resolution.gameId}:${resolution.ply}`);
      resolvedTimestamps.push(resolution.resolvedAt);
    }
    for (const puzzle of solvedPuzzles) {
      if (ownedPuzzleGameIds.has(puzzle.gameId)) {
        resolvedKeys.add(`${puzzle.gameId}:${puzzle.ply}`);
        if (puzzle.solvedAt) resolvedTimestamps.push(puzzle.solvedAt);
      }
    }

    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const resolvedDays = new Set(resolvedTimestamps.map(utcDayKey));
    const daily = await getDailyPuzzle(userId);

    return NextResponse.json({
      resolvedKeys: [...resolvedKeys],
      weeklyResolvedCount: resolvedThisWeek.size,
      streakDays: streakDays(resolvedDays, now),
      todayResolvedCount: resolvedTimestamps.filter((at) => at >= todayStart).length,
      totalGames,
      evaluatedGames,
      pendingEvaluationJobs,
      dailyPuzzle: daily.puzzle,
      dailyTrackingAvailable: daily.trackingAvailable,
      hasFlaggedPositions: daily.hasFlaggedPositions,
      autopsyHero,
      whatChanged: visibleWhatChanged,
      journeyEvents,
      recentGames: recentGames.map((game) => ({
        gameId: game.id,
        opponentUsername: game.opponentUsername,
        result: game.result,
        openingName: game.openingName,
        playedAt: game.lichessCreatedAt?.getTime() ?? null,
      })),
    });
  } catch (error) {
    console.error("Profile home summary failed:", error);
    return NextResponse.json({ error: "home summary unavailable" }, { status: 500 });
  }
}
