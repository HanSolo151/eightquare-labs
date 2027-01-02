import assert from "node:assert/strict";
import { NODE_BY_ID, computeNodeScores, scoreColor, type SkillMapGame } from "../lib/skillmap/nodes";
import { lichessUserRating } from "../lib/skillmap/rating";

function game(index: number, overrides: Partial<SkillMapGame> = {}): SkillMapGame {
  return {
    id: `g-${index}`, opponentUsername: `opponent-${index}`, result: "loss", playerColor: "white", moves: Array.from({ length: 80 }, () => "e4"),
    openingName: "Test opening", userRatingAtTime: 1500 + index, lichessCreatedAt: new Date(1_700_000_000_000 + index * 1000),
    createdAt: new Date(1_700_000_000_000 + index * 1000), clocks: Array.from({ length: 80 }, () => 6000), eval: null, flags: [], criticalEvals: [],
    ...overrides,
  };
}

const accuracyGames = Array.from({ length: 5 }, (_, index) => game(index, {
  eval: { source: "browser_deep_stockfish", points: [
    { ply: 0, cpBefore: 100, cpAfter: 80 }, { ply: 1, cpBefore: 100, cpAfter: -100 },
  ] },
}));
const accuracy = NODE_BY_ID.accuracy.computeScore({ games: accuracyGames });
assert.equal(accuracy.sampleSize, 5);
assert.equal(accuracy.score, 100 - Math.log10(30) * 25);
assert.equal(NODE_BY_ID.accuracy.computeScore({ games: [game(0)] }).score, null);

const blunderGames = Array.from({ length: 5 }, (_, index) => game(index, {
  flags: index === 0 ? [{ ply: 20, severity: "major", cpLoss: 500, mateBefore: null, mateAfter: null, clockRemainingSec: 60, color: "white" }] : [],
}));
assert.equal(NODE_BY_ID.blunders.computeScore({ games: blunderGames }).score, 95);
const tacticalGames = Array.from({ length: 5 }, (_, index) => game(index, {
  flags: index === 0 ? [{ ply: 20, severity: "medium", cpLoss: 300, mateBefore: null, mateAfter: null, clockRemainingSec: 60, color: "white" }] : [],
}));
assert.equal(NODE_BY_ID.tactics.computeScore({ games: tacticalGames }).score, 80);

const timeGames = Array.from({ length: 10 }, (_, index) => game(index, {
  clocks: index === 0 ? [...Array(78).fill(6000), 2500, 6000] : Array(80).fill(6000),
}));
assert.equal(NODE_BY_ID.time.computeScore({ games: timeGames }).score, 80);
assert.equal(NODE_BY_ID.time.computeScore({ games: timeGames.slice(0, 9) }).score, null);

const openingGames = Array.from({ length: 10 }, (_, index) => game(index, {
  moves: Array(30).fill("e4"), result: index === 0 ? "win" : "loss",
}));
assert.equal(NODE_BY_ID.opening.computeScore({ games: openingGames }).score, 10);
const endgameGames = Array.from({ length: 5 }, (_, index) => game(index, {
  moves: Array(80).fill("e4"), result: index < 2 ? "win" : index < 4 ? "draw" : "loss",
}));
assert.equal(NODE_BY_ID.endgame.computeScore({ games: endgameGames }).score, 60);
assert.equal(computeNodeScores([game(0)]).endgame.score, null);
assert.equal(scoreColor(0), "hsl(120 0% 95%)");
assert.equal(scoreColor(100), "hsl(120 100% 50%)");
assert.equal(lichessUserRating({ players: { white: { user: { name: "Aryan" }, rating: 1510 }, black: { user: { name: "Opponent" }, rating: 1490 } } }, "aryan"), 1510);
assert.equal(lichessUserRating({ players: { black: { user: { name: "Aryan" }, rating: 1510 } } }, "aryan"), 1510);
assert.equal(lichessUserRating({ players: { black: { user: { name: "Aryan" }, rating: "1510" } } }, "aryan"), null);

console.log("Skill map node score checks passed.");
