import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth/session";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Binds an email address to the signed-in account. Lichess-first users have
// no email; Google users already have one and this is a no-op guard.
export async function POST(req: NextRequest) {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (user.email) return NextResponse.json({ error: "This account already has an email bound." }, { status: 409 });

  const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (taken) return NextResponse.json({ error: "That email is already registered to another account." }, { status: 409 });

  await prisma.user.update({ where: { id: userId }, data: { email } });
  return NextResponse.json({ ok: true });
}
