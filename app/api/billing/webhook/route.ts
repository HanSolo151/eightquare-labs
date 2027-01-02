import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/billing/stripe";
import { transitionForStripeEvent } from "@/lib/billing/stripeTransitions";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !signature) return NextResponse.json({ error: "webhook is not configured" }, { status: 400 });
  let event: Stripe.Event;
  try { event = stripe().webhooks.constructEvent(await request.text(), signature, secret); }
  catch { return NextResponse.json({ error: "invalid signature" }, { status: 400 }); }
  const object = event.data.object as Stripe.Checkout.Session | Stripe.Subscription;
  const metadataUserId = object.metadata?.userId;
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const userId = session.metadata?.userId ?? session.client_reference_id;
    const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
    const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
    const transition = transitionForStripeEvent(event.type, undefined, subscriptionId);
    if (userId && customerId && transition) await prisma.user.update({ where: { id: userId }, data: { plan: transition.plan, stripeCustomerId: customerId, stripeSubscriptionId: transition.stripeSubscriptionId } });
  } else if (event.type === "customer.subscription.updated") {
    const subscription = event.data.object as Stripe.Subscription;
    const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
    const user = metadataUserId ? await prisma.user.findUnique({ where: { id: metadataUserId }, select: { id: true } }) : await prisma.user.findUnique({ where: { stripeCustomerId: customerId }, select: { id: true } });
    const transition = transitionForStripeEvent(event.type, subscription.status, subscription.id);
    if (user && transition) await prisma.user.update({ where: { id: user.id }, data: { plan: transition.plan, stripeCustomerId: customerId, stripeSubscriptionId: transition.stripeSubscriptionId } });
  } else if (event.type === "customer.subscription.deleted") {
    const subscription = event.data.object as Stripe.Subscription;
    const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
    const transition = transitionForStripeEvent(event.type, subscription.status, subscription.id);
    if (transition) await prisma.user.updateMany({ where: { stripeCustomerId: customerId }, data: { plan: transition.plan, stripeSubscriptionId: transition.stripeSubscriptionId } });
  }
  return NextResponse.json({ received: true });
}
