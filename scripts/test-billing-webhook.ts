import assert from "node:assert/strict";
import { transitionForStripeEvent } from "../lib/billing/stripeTransitions";
assert.deepEqual(transitionForStripeEvent("checkout.session.completed", undefined, "sub_1"), { plan: "pro", stripeSubscriptionId: "sub_1" });
assert.deepEqual(transitionForStripeEvent("customer.subscription.updated", "trialing", "sub_2"), { plan: "pro", stripeSubscriptionId: "sub_2" });
assert.deepEqual(transitionForStripeEvent("customer.subscription.updated", "past_due", "sub_2"), { plan: "free", stripeSubscriptionId: null });
assert.deepEqual(transitionForStripeEvent("customer.subscription.deleted", "canceled", "sub_2"), { plan: "free", stripeSubscriptionId: null });
assert.equal(transitionForStripeEvent("invoice.paid"), null);
console.log("Stripe webhook transition checks passed.");
