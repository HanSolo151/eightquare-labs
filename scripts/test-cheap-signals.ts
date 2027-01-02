import assert from "node:assert/strict";
import { computeCheapSignals, normalizeLichessGames, selectDiagnosisInsight, type LichessGame } from "../lib/diagnosis/cheapSignals";
import { mintDiagnosisToken, verifyDiagnosisToken } from "../lib/diagnosis/token";
import type { LichessRawGame } from "../lib/lichess/fetchGames";

function rawGame(options: {
  id: string;
  color?: "white" | "black";
  result?: "win" | "draw" | "loss";
  rating?: number;
  opening?: string;
  speed?: string;
  status?: string;
  moveCount?: number;
  firstMoveSpendSec?: number;
  finalClockSec?: number;
}): LichessRawGame {
  const color = options.color ?? "white";
  const result = options.result ?? "win";
  const winner = result === "draw" ? undefined : result === "win" ? color : color === "white" ? "black" : "white";
  const clocks: number[] = [];
  let whiteClock = 600;
  let blackClock = 600;
  const moveCount = options.moveCount ?? 24;
  for (let ply = 0; ply < moveCount; ply++) {
    const mover = ply % 2 === 0 ? "white" : "black";
    const isUserMove = mover === color;
    const spent = isUserMove && ply === (color === "white" ? 0 : 1)
      ? options.firstMoveSpendSec ?? 8
      : 3;
    if (mover === "white") whiteClock = Math.max(0, whiteClock - spent + 2);
    else blackClock = Math.max(0, blackClock - spent + 2);
    clocks.push(Math.round((mover === color && ply === moveCount - (moveCount % 2 === (color === "white" ? 0 : 1) ? 2 : 1)
      ? options.finalClockSec ?? (options.result === "loss" ? 18 : 420)
      : mover === "white" ? whiteClock : blackClock) * 100));
  }
  return {
    id: options.id,
    players: {
      white: { user: { name: color === "white" ? "TestPlayer" : `opponent-${options.id}` }, rating: color === "white" ? options.rating ?? 1400 : 1410 },
      black: { user: { name: color === "black" ? "TestPlayer" : `opponent-${options.id}` }, rating: color === "black" ? options.rating ?? 1400 : 1410 },
    },
    winner,
    status: options.status ?? (result === "draw" ? "draw" : "mate"),
    moves: Array.from({ length: moveCount }, (_, index) => index % 2 ? "Nf6" : "Nf3").join(" "),
    clocks,
    clock: { initial: 600, increment: 2 },
    opening: { name: options.opening ?? "Test Opening", eco: "C20" },
    speed: options.speed ?? "blitz",
    createdAt: Number(options.id.replace(/\D/g, "")) || 1,
  };
}

const mixedGames = [
  rawGame({ id: "g1", color: "white", result: "win" }),
  rawGame({ id: "g2", color: "black", result: "loss" }),
  { ...rawGame({ id: "g3" }), players: { white: { user: { name: "someone-else" } }, black: { user: { name: "other" } } } },
  rawGame({ id: "g4", status: "aborted" }),
];
const normalized = normalizeLichessGames(mixedGames, "testplayer");
assert.equal(normalized.length, 2, "games not belonging to the username and aborted games are dropped");
assert.equal(normalized[0].result, "win");
assert.equal(normalized[1].color, "black");
assert.equal(normalized[1].result, "loss", "results are normalized from the player's perspective");
assert.equal(normalized[0].moveCount, 24);

const small = normalizeLichessGames([
  rawGame({ id: "g1", result: "loss" }),
  rawGame({ id: "g2", result: "win" }),
  rawGame({ id: "g3", result: "draw" }),
], "TestPlayer");
assert.ok(computeCheapSignals(small).every((signal) => signal.confidence === "insufficient"), "no signal is confident below its sample threshold");

const activeRaw = Array.from({ length: 20 }, (_, index) => rawGame({
  id: `g${index + 1}`,
  color: index % 2 ? "black" : "white",
  result: index % 3 === 0 ? "loss" : "win",
  opening: index < 12 ? "Test Opening" : "Other Opening",
  rating: 1400 + index * 8,
  speed: "blitz",
  firstMoveSpendSec: index % 2 ? 1 : 9,
  finalClockSec: index % 3 === 0 ? 18 : 300,
  status: index % 3 === 0 ? "outoftime" : index % 4 === 0 ? "resign" : "mate",
  moveCount: index % 3 === 0 ? 18 : 28,
}));
const active = normalizeLichessGames(activeRaw, "TestPlayer");
const signals = computeCheapSignals(active);
assert.equal(signals.length, 7);
assert.ok(signals.some((signal) => signal.confidence === "high"), "an active, sufficiently sampled player gets at least one actionable signal");
assert.equal(selectDiagnosisInsight(signals)?.confidence, "high", "the claim insight prefers a sample-backed signal");
assert.equal(selectDiagnosisInsight(computeCheapSignals(small))?.type, "opening_performance", "low-sample fallback selection is stable");
for (const signal of signals) {
  const requiredMinimum = {
    opening_performance: 5,
    time_scramble: 8,
    clock_burn: 8,
    loss_length: 10,
    rating_trajectory: 8,
    resignation_rate: 8,
    first_move_latency: 8,
  }[signal.type];
  if (signal.confidence === "high") assert.ok(signal.sampleSize >= requiredMinimum, `${signal.type} must meet its minimum sample`);
}
assert.match(signals.find((signal) => signal.type === "opening_performance")?.detail ?? "", /most-played opening is Test Opening/);
assert.match(signals.find((signal) => signal.type === "time_scramble")?.detail ?? "", /not an engine judgment/);
assert.equal(signals.find((signal) => signal.type === "first_move_latency")?.sampleSize, 20);

const noClock: LichessGame[] = Array.from({ length: 8 }, (_, index) => ({
  id: `plain-${index}`, result: "loss", color: "white", opening: "Unknown", speed: "rapid", playerRating: 1500,
  moveCount: 30, clocks: null, clockInitialSec: null, clockIncrementSec: 0, status: "resign", createdAt: index,
}));
assert.equal(computeCheapSignals(noClock).find((signal) => signal.type === "clock_burn")?.confidence, "insufficient");

process.env.AUTH_SECRET = "fixture-auth-secret-that-is-long-enough-for-hmac-tests";
const sampleInsight = signals[0];
const token = mintDiagnosisToken({ username: "TestPlayer", insight: sampleInsight, gameCount: active.length, signalTypes: signals.filter((signal) => signal.confidence === "high").map((signal) => signal.type), now: 1_000 });
assert.equal(verifyDiagnosisToken(token, 2_000)?.username, "TestPlayer");
assert.equal(verifyDiagnosisToken(token, 2_000)?.gameCount, active.length);
assert.equal(verifyDiagnosisToken(`${token.slice(0, -1)}x`, 2_000), null, "tampered tokens are rejected");
assert.equal(verifyDiagnosisToken(token, 1_000 + 31 * 24 * 60 * 60 * 1000), null, "expired tokens are rejected");

console.log("Cheap signal checks passed.");

