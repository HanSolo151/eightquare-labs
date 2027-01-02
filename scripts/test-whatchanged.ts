import assert from "node:assert/strict";
import { deriveWhatChanged, type WhatChangedWindowCounts } from "@/lib/dashboard/whatChanged";

function scenario(overrides: Partial<WhatChangedWindowCounts> = {}): WhatChangedWindowCounts {
  return {
    totalGames: 24,
    recentWindowGames: 12,
    priorWindowGames: 11,
    behaviorCounts: new Map([["tilt_cascade", { prior: 4, recent: 0 }]]),
    ...overrides,
  };
}

assert.equal(deriveWhatChanged(scenario({ totalGames: 9 })).state, "cold_start");
assert.equal(deriveWhatChanged(scenario({ recentWindowGames: 9 })).state, "insufficient");
assert.equal(deriveWhatChanged(scenario({ behaviorCounts: new Map([["tilt_cascade", { prior: 2, recent: 0 }]]) })).state, "insufficient");
assert.equal(deriveWhatChanged(scenario()).state, "claim");

const inverse = deriveWhatChanged(scenario({
  behaviorCounts: new Map([
    ["tilt_cascade", { prior: 4, recent: 0 }],
    ["time_paradox", { prior: 0, recent: 3 }],
  ]),
}));
assert.equal(inverse.state, "inverse");
assert.equal(inverse.replacementLabel, "time-pressure flags");

console.log("What Changed sample guard checks passed.");
