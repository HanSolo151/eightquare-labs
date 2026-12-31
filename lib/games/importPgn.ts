import { Chess } from "chess.js";
import { createHash } from "node:crypto";
import type { ParsedGame } from "@/types";
import { classifyOpening, movesToUci, openingNameForEco } from "@/lib/openings/classify";

export interface PgnImportResult {
  game: ParsedGame;
  /** Stable dedup key derived from the PGN text — becomes lichessGameId. */
  pgnHash: string;
}

function headerString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function headerRating(value: unknown): number | null {
  const parsed = typeof value === "string" ? Number.parseInt(value, 10) : NaN;
  return Number.isInteger(parsed) && parsed > 0 && parsed < 4000 ? parsed : null;
}

function headerDate(value: unknown): number | null {
  // PGN dates are "YYYY.MM.DD" (sometimes partial "YYYY.MM" / "YYYY").
  const match = typeof value === "string" ? /^(\d{4})(?:\.(\d{2}))?(?:\.(\d{2}))?/.exec(value.trim()) : null;
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2] ?? "1") - 1, Number(match[3] ?? "1")));
  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

/**
 * Parses a single-game PGN into the same ParsedGame shape the sync pipeline
 * produces, so imported games flow through eval/flag/profile code unchanged.
 * Returns null on unparseable input; throws Error for parseable-but-rejected
 * cases (custom FEN starts, unfinished games).
 */
export function parsePgnGame(pgn: string, playerColor: "white" | "black"): PgnImportResult | null {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    return null;
  }

  const header = chess.header() as Record<string, unknown>;
  if (headerString(header.FEN)) {
    throw new Error("PGNs that start from a custom position aren't supported yet — paste games from the initial position.");
  }
  const moves = chess.history();
  if (moves.length === 0) {
    throw new Error("No moves found in that PGN.");
  }

  const resultMarker = headerString(header.Result);
  const isDrawn = resultMarker === "1/2-1/2" || chess.isStalemate() || chess.isDraw();
  const winner: "white" | "black" | "draw" | null =
    resultMarker === "1-0" || (chess.isCheckmate() && chess.turn() === "b") ? "white"
    : resultMarker === "0-1" || (chess.isCheckmate() && chess.turn() === "w") ? "black"
    : isDrawn ? "draw"
    : null;
  if (!winner) {
    throw new Error("That game has no result — finish it or add a result marker (1-0, 0-1, 1/2-1/2).");
  }

  const playerWon = winner === playerColor;
  const playerLost = winner !== "draw" && winner !== playerColor;
  const result: ParsedGame["result"] = winner === "draw" ? "draw" : playerWon ? "win" : playerLost ? "loss" : "draw";

  const pgnHash = createHash("sha256").update(pgn.replace(/\s+/g, " ").trim()).digest("hex").slice(0, 24);

  return {
    pgnHash,
    game: {
      id: `pgn:${pgnHash}`,
      playerColor,
      opponentUsername: headerString(header[playerColor === "white" ? "Black" : "White"]) ?? "unknown",
      opponentRating: headerRating(header[playerColor === "white" ? "BlackElo" : "WhiteElo"]),
      playerRating: headerRating(header[playerColor === "white" ? "WhiteElo" : "BlackElo"]),
      moves,
      clocks: null,
      clockInitialSec: null,
      clockIncrementSec: null,
      openingName: headerString(header.Opening) ?? headerString(header.Variation)
        ?? classifyOpening(movesToUci(moves) ?? [])
        ?? openingNameForEco(headerString(header.ECO)),
      openingEco: headerString(header.ECO),
      result,
      rated: false,
      speed: "pgn",
      createdAt: headerDate(header.UTCDate) ?? headerDate(header.Date) ?? Date.now(),
    },
  };
}
