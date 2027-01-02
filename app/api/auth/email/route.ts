import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createMagicLink } from "@/lib/email/magicLink";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_COOLDOWN_MS = 60 * 1000;

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const email = typeof (body as { email?: unknown })?.email === "string"
    ? (body as { email: string }).email.trim().toLowerCase()
    : "";
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return NextResponse.json({ error: "enter a valid email address" }, { status: 400 });
  }
  const requestedCallback = typeof (body as { callbackUrl?: unknown })?.callbackUrl === "string"
    ? (body as { callbackUrl: string }).callbackUrl
    : "/dashboard/home";
  const callbackUrl = requestedCallback === "/claim/diagnosis" ? requestedCallback : "/dashboard/home";

  // Cheap per-email cooldown so the endpoint can't be used to spam a victim's
  // inbox. Always returns ok — never reveals whether an account exists.
  const recent = await prisma.emailLoginToken.findFirst({
    where: { email, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) } },
    select: { id: true },
  });
  if (recent) return NextResponse.json({ ok: true });

  try {
    const { devLink } = await createMagicLink(email, callbackUrl);
    return NextResponse.json({ ok: true, ...(devLink ? { devLink } : {}) });
  } catch (error) {
    console.error("Magic link send failed:", error);
    return NextResponse.json({ error: "could not send sign-in email" }, { status: 500 });
  }
}
