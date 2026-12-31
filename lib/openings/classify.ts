import { Chess } from "chess.js";
import openingBook from "./openingBook.json";
import ecoNames from "./ecoNames.json";

const BOOK = openingBook as Record<string, string>;
const ECO_NAMES = ecoNames as Record<string, string>;

const UCI_MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

/**
 * Replays a stored SAN (or UCI) move list and returns "e2e4"-style UCI
 * strings for classifyOpening. Returns null when the game can't be replayed
 * from the initial position.
 */
export function movesToUci(moves: string[]): string[] | null {
  const chess = new Chess();
  const uci: string[] = [];
  for (const token of moves) {
    try {
      const move = UCI_MOVE.test(token)
        ? chess.move({ from: token.slice(0, 2), to: token.slice(2, 4), promotion: token[4] as "q" | "r" | "b" | "n" | undefined })
        : chess.move(token);
      if (!move) return null;
      uci.push(move.from + move.to + (move.promotion ?? ""));
    } catch {
      return null;
    }
  }
  return uci;
}

/**
 * Names a game from its moves alone, using the lichess chess-openings book.
 * `uciMoves` are "e2e4"-style strings (chess.js verbose from+to+promotion).
 * Returns the most specific name whose line is a prefix of the game, or null
 * when the game leaves every known line immediately.
 */
export function classifyOpening(uciMoves: string[]): string | null {
  let prefix = "";
  let name: string | null = null;
  for (const uci of uciMoves) {
    prefix += uci;
    const hit = BOOK[prefix];
    if (hit) name = hit;
  }
  return name;
}

/** Canonical name for a bare ECO code ("E61" → "King's Indian Defense"). */
export function openingNameForEco(eco: string | null | undefined): string | null {
  if (!eco) return null;
  return ECO_NAMES[eco.trim().toUpperCase()] ?? null;
}

/** Display fallback chain: recorded name → move-derived name is handled at
 * write time; this covers rows that only have an ECO code. */
export function openingDisplayName(name: string | null, eco: string | null): string | null {
  return name ?? openingNameForEco(eco);
}
