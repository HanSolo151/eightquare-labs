import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { track } from "@/lib/analytics/track";
import { addReviewDays, isRetryableSparResult, nextSparReviewDays } from "@/lib/spar/schedule";

const ATTEMPT_OUTCOMES = new Set(["win", "draw", "loss"]);

export async function POST(request: NextRequest) {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null) as {
    gameId?: unknown;
    ply?: unknown;
    outcome?: unknown;
    plies?: unknown;
    usedAssist?: unknown;
  } | null;
  if (
    typeof body?.gameId !== "string" || !body.gameId.trim() || body.gameId.length > 128 ||
    typeof body?.ply !== "number" || !Number.isSafeInteger(body.ply) || body.ply < 0 ||
    typeof body?.outcome !== "string" || !ATTEMPT_OUTCOMES.has(body.outcome) ||
    (body?.plies !== undefined && (typeof body.plies !== "number" || !Number.isSafeInteger(body.plies) || body.plies < 0 || body.plies > 600)) ||
    (body?.usedAssist !== undefined && typeof body.usedAssist !== "boolean")
  ) {
    return NextResponse.json({ error: "valid gameId, ply, outcome, plies, and usedAssist are required" }, { status: 400 });
  }

  const gameId = body.gameId.trim();
  try {
    const outcome = body.outcome as "win" | "draw" | "loss";
    const usedAssist = (body.usedAssist as boolean | undefined) ?? false;
    const now = new Date();
    const scheduled = await prisma.$transaction(async (tx) => {
      const flag = await tx.flaggedMove.findFirst({
        where: { gameId, ply: body.ply as number, game: { userId } },
        select: { id: true },
      });
      if (!flag) return null;
      const user = await tx.user.findUnique({ where: { id: userId }, select: { plan: true } });
      const prior = user?.plan === "pro" ? await tx.sparAttempt.findMany({
        where: { userId, gameId, ply: body.ply as number },
        orderBy: { createdAt: "desc" },
        take: 4,
        select: { outcome: true, usedAssist: true, nextReviewAt: true, createdAt: true },
      }) : [];
      const scheduledInterval = user?.plan === "pro" ? nextSparReviewDays(outcome, usedAssist, prior.map((attempt) => ({
        outcome: attempt.outcome as "win" | "draw" | "loss",
        usedAssist: attempt.usedAssist,
        nextReviewAt: attempt.nextReviewAt,
        createdAt: attempt.createdAt,
      }))) : null;
      const nextReviewAt = scheduledInterval === null ? null : addReviewDays(now, scheduledInterval);
      await tx.sparAttempt.updateMany({
        where: { userId, gameId, ply: body.ply as number, nextReviewAt: { not: null } },
        data: { nextReviewAt: null },
      });
      await tx.sparAttempt.create({
        data: {
          userId,
          gameId,
          ply: body.ply as number,
          outcome,
          plies: (body.plies as number | undefined) ?? 0,
          usedAssist,
          nextReviewAt,
        },
      });
      return { nextReviewAt, intervalDays: scheduledInterval };
    });
    if (!scheduled) return NextResponse.json({ error: "flagged position not found" }, { status: 404 });
    if (scheduled.nextReviewAt) await track("spar.retry.scheduled", {
      positionId: `${gameId}:${body.ply}`,
      nextReviewAt: scheduled.nextReviewAt.toISOString(),
    }, userId);
    return NextResponse.json({
      ok: true,
      intervalDays: scheduled.intervalDays,
      nextReviewAt: scheduled.nextReviewAt?.toISOString() ?? null,
      retryable: isRetryableSparResult(outcome, usedAssist),
    });
  } catch (error) {
    console.error("Spar attempt save failed:", error);
    return NextResponse.json({ error: "could not save spar attempt" }, { status: 500 });
  }
}
