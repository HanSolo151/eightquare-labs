import { Chess } from "chess.js";
import type { ParsedGame } from "@/types";
import { classifyOpening, movesToUci, openingNameForEco } from "@/lib/openings/classify";

/** "H:MM:SS.d" / "M:SS.d" / seconds → centiseconds, matching Lichess `clocks`. */
function clockToCentiseconds(raw: string): number | null {
  const parts = raw.trim().split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  let seconds = 0;
  if (parts.length === 3) seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
  else if (parts.length === 2) seconds = parts[0] * 60 + parts[1];
  else if (parts.length === 1) seconds = parts[0];
  else return null;
  return Math.max(0, Math.round(seconds * 100));
}

/** Extracts `[%clk …]` annotations (one per ply, in move order) from PGN text. */
function extractClocks(pgn: string): number[] | null {
  const matches = [...pgn.matchAll(/\[%clk\s+([0-9:.]+)\]/g)];
  if (matches.length === 0) return null;
  const clocks = matches.map((m) => clockToCentiseconds(m[1]));
  return clocks.every((c): c is number => c !== null) ? clocks : null;
}

/** "600+5" / "600" / "1/86400" → { initialSec, incrementSec }. */
function parseTimeControl(header: string | undefined): { initial: number | null; increment: number | null } {
  if (!header) return { initial: null, increment: null };
  const base = header.split("+")[0];
  const increment = header.includes("+") ? Number(header.split("+")[1]) : 0;
  const initial = base.includes("/") ? 86400 / Number(base.split("/")[1]) : Number(base);
  return {
    initial: Number.isFinite(initial) && initial > 0 ? initial : null,
    increment: Number.isFinite(increment) && increment >= 0 ? increment : null,
  };
}

function playerName(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (raw && typeof raw === "object") return String((raw as Record<string, unknown>).username ?? "");
  return "";
}

function playerRating(raw: unknown): number | null {
  if (raw && typeof raw === "object") {
    const rating = Number((raw as Record<string, unknown>).rating);
    return Number.isFinite(rating) && rating > 0 ? rating : null;
  }
  return null;
}

export function parsePgn(item: Record<string, unknown>, username: string): ParsedGame | null {
  const pgn = typeof item.pgn === "string" ? item.pgn : "";
  const white = playerName(item.white);
  const black = playerName(item.black);
  const isWhite = white.toLowerCase() === username.toLowerCase();
  const isBlack = black.toLowerCase() === username.toLowerCase();
  if (!pgn || (!isWhite && !isBlack)) return null;
  const chess = new Chess();
  try { chess.loadPgn(pgn); } catch { return null; }
  const headers = chess.getHeaders();
  const moves = chess.history();
  if (!moves.length) return null;
  const outcome = headers.Result === (isWhite ? "1-0" : "0-1") ? "win" : headers.Result === "1/2-1/2" ? "draw" : "loss";
  const id = typeof item.url === "string" ? item.url.split("/").pop()! : `${item.end_time}-${white}-${black}`;
  const clocks = extractClocks(pgn);
  const { initial, increment } = parseTimeControl(headers.TimeControl);
  return { id, playerColor: isWhite ? "white" : "black", opponentUsername: isWhite ? black : white,
    opponentRating: playerRating(item[isWhite ? "black" : "white"]),
    playerRating: playerRating(item[isWhite ? "white" : "black"]),
    moves,
    clocks: clocks && clocks.length === moves.length ? clocks : null,
    clockInitialSec: initial, clockIncrementSec: increment,
    // Chess.com PGNs carry an ECO code but usually no Opening tag, so fall
    // back to classifying the line from the moves, then to the ECO name.
    openingName: (typeof headers.Opening === "string" && headers.Opening.trim() ? headers.Opening.trim() : null)
      ?? classifyOpening(movesToUci(moves) ?? [])
      ?? openingNameForEco(typeof headers.ECO === "string" ? headers.ECO : null),
    openingEco: headers.ECO ?? null,
    result: outcome, rated: item.rated === true, speed: typeof item.time_class === "string" ? item.time_class : null,
    createdAt: typeof item.end_time === "number" ? item.end_time * 1000 : null };
}
