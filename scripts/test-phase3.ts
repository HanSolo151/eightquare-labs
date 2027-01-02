import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/diagnosis/route";
import { verifyDiagnosisToken } from "@/lib/diagnosis/token";
import { parseLichessExportPointAtPly } from "@/lib/lichess/exportAnalysis";
import { resolveCriticalMove } from "@/lib/eval/resolveCriticalMove";

process.env.AUTH_SECRET = "phase-3-test-secret-value-with-32-bytes-minimum";
process.env.ANONYMOUS_DIAGNOSIS_ENABLED = "1";

const rawGames = Array.from({ length: 10 }, (_, index) => ({
  id: `phase3-${index}`,
  moves: "e2e4 e7e5",
  players: {
    white: { user: { name: "phase3test" }, rating: 1500 },
    black: { user: { name: `opponent${index}` }, rating: 1500 },
  },
  winner: index < 5 ? "white" : "black",
  status: "mate",
  speed: "blitz",
  rated: true,
}));

const originalFetch = globalThis.fetch;
globalThis.fetch = async (input) => {
  assert.match(String(input), /lichess\.org\/api\/games\/user\/phase3test/);
  return new Response(rawGames.map((game) => JSON.stringify(game)).join("\n"), {
    status: 200,
    headers: { "Content-Type": "application/x-ndjson" },
  });
};

async function main() {
try {
  const request = new NextRequest("http://localhost/api/diagnosis", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": "phase3-test" },
    body: JSON.stringify({
      username: "phase3test",
      insight: { type: "resignation_rate", headline: "FABRICATED", detail: "false", sampleSize: 999, confidence: "high" },
      signalTypes: ["resignation_rate"],
    }),
  });
  const response = await POST(request);
  assert.equal(response.status, 200);
  const result = await response.json() as { insight: { headline: string }; signalTypes: string[] };
  assert.notEqual(result.insight.headline, "FABRICATED");
  assert.ok(result.insight.headline.startsWith("Your losses average"));
  const cookie = response.cookies.get("eightsquare-diagnosis")?.value;
  const claim = verifyDiagnosisToken(cookie);
  assert.ok(claim);
  assert.equal(claim.insight.headline, result.insight.headline);
  assert.equal(claim.insight.type, "loss_length");

  const exportAnalysis = [
    { eval: 35, depth: 18, best: "e7e5" },
    { eval: -10, depth: 19, best: "g1f3" },
  ];
  const exportPoint = parseLichessExportPointAtPly(exportAnalysis, 1, 2);
  assert.equal(exportPoint?.cpBefore, -35, "black move is converted from White POV");
  assert.equal(exportPoint?.cpAfter, 10);
  assert.equal(exportPoint?.source, "lichess_export");
  assert.equal(parseLichessExportPointAtPly([{ eval: 0, depth: 10 }], 1, 2), null);
  assert.equal(parseLichessExportPointAtPly(exportAnalysis, 0, 2), null, "export data has no initial position eval");

  let stockfishCalls = 0;
  const cloudResolution = await resolveCriticalMove({
    ply: 0,
    cloud: async () => ({ before: { cp: 10, mate: null, depth: 20, bestMoveUci: "e2e4" }, after: { cp: -20, mate: null, depth: 18, bestMoveUci: "e7e5" } }),
    exported: null,
    stockfish: async () => { stockfishCalls++; throw new Error("Stockfish should not run on cloud hit"); },
  });
  assert.equal(cloudResolution.source, "lichess_cloud");
  assert.equal(stockfishCalls, 0);
  const fallbackResolution = await resolveCriticalMove({
    ply: 1,
    cloud: async () => ({ before: null, after: null }),
    exported: null,
    stockfish: async () => ({ before: { cp: 25, mate: null, depth: 16, bestMoveUci: "e7e5" }, after: { cp: -40, mate: null, depth: 16, bestMoveUci: "g1f3" } }),
  });
  assert.equal(fallbackResolution.source, "server_stockfish");
  assert.equal(fallbackResolution.point.source, "server_stockfish");
  console.log("Phase 3 diagnosis attestation and export eval tests passed.");
} finally {
  globalThis.fetch = originalFetch;
}
}

void main();
