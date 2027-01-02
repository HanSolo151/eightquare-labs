import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyUnsubscribeToken } from "@/lib/email/weeklyDigest";
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const userId = verifyUnsubscribeToken(token);
  if (!userId) return NextResponse.json({ error: "invalid or expired unsubscribe link" }, { status: 400 });
  await prisma.user.updateMany({ where: { id: userId }, data: { digestUnsubscribedAt: new Date() } });
  return new Response("You are unsubscribed from EightSquare weekly digests.", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
