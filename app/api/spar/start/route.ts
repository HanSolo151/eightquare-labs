import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { dailySparLimitReached } from "@/lib/billing/limits";

export async function POST(request: Request) {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => ({})) as { gameId?: unknown; ply?: unknown } | null;
  if (body?.gameId !== undefined && (typeof body.gameId !== "string" || !body.gameId || !Number.isSafeInteger(body.ply) || (body.ply as number) < 0)) return NextResponse.json({ error: "invalid position" }, { status: 400 });
  const start = new Date(); start.setUTCHours(0, 0, 0, 0);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId }, select: { plan: true } });
      if (!user) return "missing";
      if (body?.gameId) {
        const flag = await tx.flaggedMove.findFirst({ where: { gameId: body.gameId, ply: body.ply as number, game: { userId } }, select: { id: true } });
        if (!flag) return "missing";
      }
      if (user.plan !== "pro") {
        const starts = await tx.analyticsEvent.count({ where: { userId, event: "spar.started", createdAt: { gte: start } } });
        if (dailySparLimitReached(user.plan, starts)) return "limit";
      }
      await tx.analyticsEvent.create({ data: { userId, event: "spar.started", properties: { positionId: body?.gameId ? `${body.gameId}:${body.ply}` : "manual-position", source: "server_gate" } } });
      return "ok";
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (result === "missing") return NextResponse.json({ error: "position not found" }, { status: 404 });
    if (result === "limit") return NextResponse.json({ error: "You've used today's free spar. Upgrade to Pro for unlimited spars.", upgradeHref: "/dashboard/upgrade" }, { status: 402 });
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ error: "could not start spar" }, { status: 500 }); }
}
