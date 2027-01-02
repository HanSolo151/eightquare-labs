import assert from "node:assert/strict";
import { addReviewDays, isRetryableSparResult, nextSparReviewDays, type PriorSparAttempt } from "../lib/spar/schedule";

const dayMs = 24 * 60 * 60 * 1000;
const attempt = (intervalDays: number, outcome: PriorSparAttempt["outcome"] = "win", usedAssist = false): PriorSparAttempt => ({
  outcome,
  usedAssist,
  createdAt: new Date(0),
  nextReviewAt: new Date(intervalDays * dayMs),
});

assert.equal(nextSparReviewDays("loss", false, []), 3);
assert.equal(nextSparReviewDays("win", true, []), 3);
assert.equal(nextSparReviewDays("win", false, []), 3);
assert.equal(nextSparReviewDays("win", false, [attempt(3, "loss")]), 7);
assert.equal(nextSparReviewDays("draw", false, [attempt(7)]), 14);
assert.equal(nextSparReviewDays("win", false, [attempt(14)]), 30);
assert.equal(nextSparReviewDays("win", false, [attempt(30)]), 30);
assert.equal(nextSparReviewDays("loss", false, [attempt(30)]), 3);
assert.equal(nextSparReviewDays("win", false, [attempt(30, "win", true)]), 7);
assert.equal(isRetryableSparResult("loss", false), true);
assert.equal(isRetryableSparResult("win", true), true);
assert.equal(isRetryableSparResult("draw", false), false);
assert.equal(addReviewDays(new Date("2027-01-01T00:00:00Z"), 3).toISOString(), "2027-01-04T00:00:00.000Z");

console.log("Spar retest schedule checks passed.");
