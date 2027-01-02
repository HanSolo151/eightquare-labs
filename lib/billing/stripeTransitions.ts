export type BillingTransition = { plan: "free" | "pro"; stripeSubscriptionId: string | null };
export function transitionForStripeEvent(type: string, status?: string, subscriptionId?: string): BillingTransition | null {
  if (type === "checkout.session.completed") return { plan: "pro", stripeSubscriptionId: subscriptionId ?? null };
  if (type === "customer.subscription.deleted") return { plan: "free", stripeSubscriptionId: null };
  if (type === "customer.subscription.updated") return { plan: status === "active" || status === "trialing" ? "pro" : "free", stripeSubscriptionId: status === "active" || status === "trialing" ? subscriptionId ?? null : null };
  return null;
}
