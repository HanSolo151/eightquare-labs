import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/billing/stripe";

export async function POST() {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const price = process.env.STRIPE_PRO_PRICE_ID;
  if (!price) return NextResponse.json({ error: "Pro billing is not configured" }, { status: 503 });
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, stripeCustomerId: true } });
  if (!user) return NextResponse.json({ error: "user not found" }, { status: 404 });
  const origin = new URL(process.env.NEXTAUTH_URL ?? "http://localhost:3000").origin;
  const session = await stripe().checkout.sessions.create({ mode: "subscription", line_items: [{ price, quantity: 1 }], client_reference_id: userId, customer: user.stripeCustomerId ?? undefined, customer_email: user.stripeCustomerId ? undefined : user.email ?? undefined, metadata: { userId }, subscription_data: { metadata: { userId } }, success_url: `${origin}/dashboard?billing=success`, cancel_url: `${origin}/dashboard/upgrade?billing=cancelled` });
  return NextResponse.json({ url: session.url });
}
