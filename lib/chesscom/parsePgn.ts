import { Chess } from "chess.js";
import type { ParsedGame } from "@/types";

export function parsePgn(item: Record<string, unknown>, username: string): ParsedGame | null {
  const pgn = typeof item.pgn === "string" ? item.pgn : "";
  const white = String(item.white ?? "");
  const black = String(item.black ?? "");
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
  return { id, playerColor: isWhite ? "white" : "black", opponentUsername: isWhite ? black : white,
    opponentRating: Number(item[isWhite ? "black" : "white"] && (item[isWhite ? "black" : "white"] as Record<string, unknown>).rating) || null,
    playerRating: Number((item[isWhite ? "white" : "black"] as Record<string, unknown> | undefined)?.rating) || null,
    moves, clocks: null, openingName: headers.Opening ?? null, openingEco: headers.ECO ?? null,
    result: outcome, rated: item.rated === true, speed: typeof item.time_class === "string" ? item.time_class : null,
    createdAt: typeof item.end_time === "number" ? item.end_time * 1000 : null };
}
