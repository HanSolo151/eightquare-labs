import assert from "node:assert/strict";
import { loadEnvConfig } from "@next/env";
import { fetchGames } from "../lib/lichess/fetchGames";
import { parseLichessExportPointAtPly } from "../lib/lichess/exportAnalysis";

loadEnvConfig(process.cwd());

function numberField(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

async function main() {
  const username = process.env.TEST_LICHESS_USERNAME?.trim();
  if (!username || !/^[A-Za-z0-9_-]{2,30}$/.test(username)) throw new Error("Set TEST_LICHESS_USERNAME to the controlled public Lichess account.");
  const games = await fetchGames({ username, max: 100, evals: true });
  const requestedId = process.env.TEST_LICHESS_GAME_ID;
  const game = games.find((candidate) => (!requestedId || candidate.id === requestedId) && typeof candidate.moves === "string" && Array.isArray(candidate.analysis) && candidate.analysis.length > 1);
  if (!game || typeof game.moves !== "string" || !Array.isArray(game.analysis)) throw new Error("No recent analysis-rich game matched the controlled account and optional TEST_LICHESS_GAME_ID.");
  const moveCount = game.moves.trim().split(/\s+/).length;
  const requestedPly = process.env.TEST_LICHESS_PLY === undefined ? null : Number(process.env.TEST_LICHESS_PLY);
  const plies = requestedPly === null
    ? Array.from({ length: Math.min(moveCount, game.analysis.length) - 1 }, (_, index) => index + 1)
    : [requestedPly];
  let checked = 0;
  for (const ply of plies) {
    const before = game.analysis[ply - 1] as Record<string, unknown> | undefined;
    const after = game.analysis[ply] as Record<string, unknown> | undefined;
    const point = parseLichessExportPointAtPly(game.analysis, ply, moveCount);
    if (!before || !after || !point) continue;
    const sign = ply % 2 === 0 ? 1 : -1;
    const expectedBefore = numberField(before.eval);
    const expectedAfter = numberField(after.eval);
    if (expectedBefore === null || expectedAfter === null) continue;
    try {
      assert.equal(point.ply, ply);
      assert.equal(point.cpBefore, expectedBefore * sign);
      assert.equal(point.cpAfter, expectedAfter * sign);
    } catch (error) {
      console.error(`FAIL game=${game.id} ply=${ply}: export point did not align to analysis[${ply - 1}] → analysis[${ply}].`);
      throw error;
    }
    checked++;
  }
  if (checked === 0) throw new Error("No adjacent centipawn annotations were available to check; set TEST_LICHESS_PLY to a known evaluated move.");
  console.log(`PASS game=${game.id}: verified ${checked} export plies against adjacent raw Lichess annotations.`);
}

main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Ply alignment check failed."); process.exitCode = 1; });
