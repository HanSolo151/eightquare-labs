import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/billing/stripe";

export async function POST() {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { stripeCustomerId: true } });
  if (!user?.stripeCustomerId) return NextResponse.json({ error: "no Stripe customer is linked" }, { status: 409 });
  const origin = new URL(process.env.NEXTAUTH_URL ?? "http://localhost:3000").origin;
  const portal = await stripe().billingPortal.sessions.create({ customer: user.stripeCustomerId, return_url: `${origin}/dashboard/upgrade` });
  return NextResponse.json({ url: portal.url });
}
