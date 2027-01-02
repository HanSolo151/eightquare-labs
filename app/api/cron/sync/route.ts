import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { runSync } from "@/lib/sync/runSync";

export const maxDuration = 300;
const USER_LIMIT = 10;
const MAX_429_RETRIES = 3;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function syncWithBackoff(userId: string) {
  for (let attempt = 0; attempt <= MAX_429_RETRIES; attempt++) {
    const result = await runSync(userId, { force: true });
    if (result.ok || result.status !== 429 || attempt === MAX_429_RETRIES) return result;
    await wait(Math.min(30_000, 1_000 * 2 ** attempt));
  }
  return { ok: false as const, error: "sync retries exhausted", status: 429 };
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const requestedUserId = request.nextUrl.searchParams.get("userId");
  const activeAfter = new Date(Date.now() - 24 * 60 * 60 * 1_000);
  try {
    const users = await prisma.user.findMany({
      where: {
        ...(requestedUserId ? { id: requestedUserId } : { lastActiveAt: { gte: activeAfter } }),
        OR: [
          { chessAccounts: { some: { provider: "lichess", isVerified: true } } },
          { lichessId: { not: null } },
        ],
      },
      orderBy: [{ lastSyncedAt: { sort: "asc", nulls: "first" } }, { lastActiveAt: "desc" }],
      take: USER_LIMIT,
      select: { id: true },
    });

    // A single-run mode is useful for a controlled acceptance fixture without
    // waiting for the Vercel schedule. It still uses the same user eligibility.
    const results = await Promise.all(users.map(async ({ id }) => ({ id, result: await syncWithBackoff(id) })));
    return NextResponse.json({
      ok: true,
      attempted: results.length,
      completed: results.filter(({ result }) => result.ok).length,
      failed: results.flatMap(({ id, result }) => result.ok ? [] : [{ id, status: result.status ?? 500, error: result.error }]),
      singleRun: Boolean(requestedUserId),
    });
  } catch (error) {
    console.error("Scheduled game sync failed", error);
    return NextResponse.json({ error: "scheduled sync failed" }, { status: 500 });
  }
}
