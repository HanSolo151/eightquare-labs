import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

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
    const flag = await prisma.flaggedMove.findFirst({
      where: { gameId, ply: body.ply as number, game: { userId } },
      select: { id: true },
    });
    if (!flag) return NextResponse.json({ error: "flagged position not found" }, { status: 404 });

    await prisma.sparAttempt.create({
      data: {
        userId,
        gameId,
        ply: body.ply as number,
        outcome: body.outcome as string,
        plies: (body.plies as number | undefined) ?? 0,
        usedAssist: (body.usedAssist as boolean | undefined) ?? false,
      },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Spar attempt save failed:", error);
    return NextResponse.json({ error: "could not save spar attempt" }, { status: 500 });
  }
}
