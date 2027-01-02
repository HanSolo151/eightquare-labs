import assert from "node:assert/strict";
import { buildSkillMapTimeline, selectKeyframeIndices } from "../lib/skillmap/timeline";
import type { SkillMapGame } from "../lib/skillmap/nodes";

function fixture(index: number): SkillMapGame {
  return {
    id: `game-${index}`, opponentUsername: `opponent-${index}`, result: index % 2 ? "win" : "loss", playerColor: "white", moves: Array(80).fill("e4"),
    openingName: "Fixture", userRatingAtTime: 1000 + index, lichessCreatedAt: new Date(Date.UTC(2020, 0, 1 + index)),
    createdAt: new Date(Date.UTC(2020, 0, 1 + index)), clocks: null, eval: null, flags: [], criticalEvals: [],
  };
}

assert.deepEqual(selectKeyframeIndices(0), []);
assert.deepEqual(selectKeyframeIndices(3), [0, 1, 2]);
assert.equal(selectKeyframeIndices(100).length, 10);
assert.equal(selectKeyframeIndices(100)[0], 0);
assert.equal(selectKeyframeIndices(100).at(-1), 99);
const games = Array.from({ length: 40 }, (_, index) => fixture(index));
const timeline = buildSkillMapTimeline(games);
assert.equal(timeline.keyframes.length, 10);
assert.equal(timeline.keyframes[0].index, 0);
assert.equal(timeline.keyframes.at(-1)?.index, 39);
assert.equal(timeline.keyframes.at(-1)?.rating, 1039);
assert.equal(timeline.keyframes.at(-1)?.timestamp.toISOString(), games[39].createdAt.toISOString());
assert.deepEqual(timeline.current, timeline.keyframes.at(-1)?.nodeScores);
assert.equal(buildSkillMapTimeline(games.slice(0, 5)).keyframes.length, 5);

console.log("Skill map timeline checks passed.");
