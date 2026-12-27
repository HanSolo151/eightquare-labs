// Server-side Maia inference for the eval pipeline. Runs the same
// maia2_rapid_fp16 ONNX model the browser worker uses, via onnxruntime-web's
// wasm backend in Node — no new dependency, no client round-trip.
//
// Deliberately narrower than rerankMoves(): no opponent-profile boosts, no
// opening tree, no Stockfish safety check. Flag findability wants Maia's raw
// "what would a typical player at this rating play" distribution, which is
// exactly baseProbability — the legal-move softmax over logits_maia.

import * as fs from "node:fs";
import * as path from "node:path";
import * as ort from "onnxruntime-web";
import { Chess } from "chess.js";
import { boardToTensor, mirrorUci } from "./boardToTensor";
import { eloToBucket } from "./eloBuckets";
import { normalizeMaiaLogits } from "./float16Logits";
import { float32ArrayToFloat16Bits } from "./float16";

export interface MaiaMoveProbability {
  uci: string;
  probability: number;
}

let sessionPromise: Promise<ort.InferenceSession> | null = null;
let vocabPromise: Promise<string[]> | null = null;

function publicPath(...segments: string[]): string {
  return path.join(process.cwd(), "public", ...segments);
}

function getSession(): Promise<ort.InferenceSession> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const bytes = await fs.promises.readFile(publicPath("models", "maia2_rapid_fp16.onnx"));
      return ort.InferenceSession.create(new Uint8Array(bytes), {
        executionProviders: ["wasm"],
      });
    })();
    // A failed load (missing file, wasm init) must not poison every later call.
    sessionPromise.catch(() => { sessionPromise = null; });
  }
  return sessionPromise;
}

function getVocab(): Promise<string[]> {
  if (!vocabPromise) {
    vocabPromise = fs.promises
      .readFile(publicPath("data", "move_vocab.json"), "utf8")
      .then((raw) => {
        const moves = JSON.parse(raw) as string[];
        if (moves.length !== 1880) {
          throw new Error(`move_vocab.json has ${moves.length} entries, expected 1880`);
        }
        return moves;
      });
    vocabPromise.catch(() => { vocabPromise = null; });
  }
  return vocabPromise;
}

function eloTensor(rating: number | null): ort.Tensor {
  return new ort.Tensor("int64", BigInt64Array.from([BigInt(eloToBucket(rating))]), [1]);
}

/**
 * Maia's conditional distribution over the legal moves at `fen`, conditioned
 * on the given ratings (side to move = self, opponent = opp). Returned sorted
 * by probability descending, keyed by real-board UCI (mirroring undone).
 */
export async function maiaMoveProbabilities(
  fen: string,
  selfRating: number | null,
  oppRating: number | null,
): Promise<MaiaMoveProbability[]> {
  const [session, vocab] = await Promise.all([getSession(), getVocab()]);

  const boardF32 = boardToTensor(fen);
  const results = await session.run({
    board: new ort.Tensor("float16", float32ArrayToFloat16Bits(boardF32), [1, 18, 8, 8]),
    elo_self: eloTensor(selfRating),
    elo_oppo: eloTensor(oppRating),
  });
  const logitsMaia = normalizeMaiaLogits(results["logits_maia"]?.data);
  if (!logitsMaia || logitsMaia.length !== vocab.length) {
    throw new Error("Maia ONNX returned invalid move logits.");
  }

  const chess = new Chess(fen);
  const legalMoves = chess.moves({ verbose: true });
  if (legalMoves.length === 0) return [];
  const mirrorMoves = chess.turn() === "b";

  // Logits live in Maia-2's canonical White-to-move orientation; for Black to
  // move the vocab UCI is the mirror of the real-board move (same convention
  // as rerankMoves).
  const legalByModelUci = new Map<string, (typeof legalMoves)[number]>();
  for (const move of legalMoves) {
    const uci = move.from + move.to + (move.promotion ?? "");
    legalByModelUci.set(mirrorMoves ? mirrorUci(uci) : uci, move);
  }

  let maxLegalLogit = -Infinity;
  for (let i = 0; i < vocab.length; i++) {
    if (!Number.isFinite(logitsMaia[i])) throw new Error(`Maia returned a non-finite logit at index ${i}`);
    if (legalByModelUci.has(vocab[i]) && logitsMaia[i] > maxLegalLogit) maxLegalLogit = logitsMaia[i];
  }
  if (!Number.isFinite(maxLegalLogit)) throw new Error("Maia vocabulary has no legal move for this position");

  let sum = 0;
  const weights = new Map<string, number>();
  for (let i = 0; i < vocab.length; i++) {
    if (!legalByModelUci.has(vocab[i])) continue;
    const weight = Math.exp(logitsMaia[i] - maxLegalLogit);
    weights.set(vocab[i], weight);
    sum += weight;
  }
  if (!(sum > 0) || !Number.isFinite(sum)) throw new Error("Maia legal-move logits could not be normalized");

  const moves: MaiaMoveProbability[] = [];
  for (const [modelUci, weight] of weights) {
    const move = legalByModelUci.get(modelUci)!;
    moves.push({
      uci: move.from + move.to + (move.promotion ?? ""),
      probability: weight / sum,
    });
  }
  moves.sort((a, b) => b.probability - a.probability);
  return moves;
}
