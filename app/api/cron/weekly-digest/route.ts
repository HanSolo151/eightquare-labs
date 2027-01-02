import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getWhatChanged } from "@/lib/dashboard/getSignatureSignals";
import { createUnsubscribeToken, buildWeeklyDigest } from "@/lib/email/weeklyDigest";
import { sendEmail } from "@/lib/email/send";

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const users = await prisma.user.findMany({ where: { plan: "pro", digestUnsubscribedAt: null, email: { not: null } }, select: { id: true, username: true, email: true } });
  const weekStart = new Date(); weekStart.setUTCDate(weekStart.getUTCDate() - 7);
  const appUrl = new URL(process.env.NEXTAUTH_URL ?? "http://localhost:3000").origin;
  let sent = 0; const errors: string[] = [];
  for (const user of users) {
    try {
      const [whatChanged, resolvedThisWeek, candidates, resolvedPositions] = await Promise.all([
        getWhatChanged(user.id),
        prisma.resolvedSparPosition.count({ where: { userId: user.id, resolvedAt: { gte: weekStart } } }),
        prisma.flaggedMove.findMany({ where: { game: { userId: user.id } }, orderBy: { cpLoss: "desc" }, select: { gameId: true, ply: true, san: true, severity: true, cpLoss: true } }),
        prisma.resolvedSparPosition.findMany({ where: { userId: user.id }, select: { gameId: true, ply: true } }),
      ]);
      const resolvedKeys = new Set(resolvedPositions.map((position) => `${position.gameId}:${position.ply}`));
      const nextAction = candidates.filter((flag) => !resolvedKeys.has(`${flag.gameId}:${flag.ply}`)).sort((a, b) => {
        const weight = (severity: string) => ({ major: 5, high: 5, medium: 3, minor: 1, low: 1 }[severity.toLowerCase()] ?? 0);
        return weight(b.severity) - weight(a.severity) || (b.cpLoss ?? 0) - (a.cpLoss ?? 0);
      })[0] ?? null;
      const token = createUnsubscribeToken(user.id);
      const digest = buildWeeklyDigest({ username: user.username, whatChanged, resolvedThisWeek, nextAction, unsubscribeUrl: `${appUrl}/api/email/unsubscribe?token=${encodeURIComponent(token)}`, appUrl });
      await sendEmail(user.email!, digest.subject, digest.html, digest.text); sent++;
    } catch (error) { errors.push(`${user.id}: ${error instanceof Error ? error.message : "send failed"}`); }
  }
  return NextResponse.json({ users: users.length, sent, errors });
}
