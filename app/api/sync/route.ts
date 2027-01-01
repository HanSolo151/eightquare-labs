import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { runSync } from "@/lib/sync/runSync";
import { isDemoMode } from "@/lib/demo/mode";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const session = await auth();
  const userId = getSessionUserId(session);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // The sample account has no real games to import.
  if (isDemoMode) {
    const totalGames = await prisma.game.count({ where: { userId } });
    return NextResponse.json({ synced: 0, totalGames, lastSyncedAt: new Date().toISOString(), historyBackfillComplete: true, skipped: false });
  }

  const body = await request.json().catch(() => ({})) as { force?: boolean; skipIncremental?: boolean };
  // Keep requests without a body equivalent to the explicit manual sync.
  const result = await runSync(userId, { force: body.force !== false, skipIncremental: body.skipIncremental === true });
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status ?? (result.error === "user not found" ? 404 : 500) }
    );
  }

  return NextResponse.json({
    synced: result.synced,
    totalGames: result.totalGames,
    lastSyncedAt: result.lastSyncedAt,
    lastGameCreatedAt: result.lastGameCreatedAt,
    historyBackfillComplete: result.historyBackfillComplete,
    skipped: result.skipped,
  });
}
