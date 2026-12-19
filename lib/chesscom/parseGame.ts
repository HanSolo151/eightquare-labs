import { Chess } from "chess.js";
import type { ParsedGame } from "@/types";

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord { return typeof value === "object" && value !== null && !Array.isArray(value) ? value as JsonRecord : {}; }
function text(value: unknown): string | null { return typeof value === "string" ? value : null; }
function number(value: unknown): number | null { return typeof value === "number" && Number.isFinite(value) ? value : null; }

function pgnTag(pgn: string, tag: string): string | null {
  const match = new RegExp(`^\\[${tag}\\s+"([^"]*)"\\]`, "m").exec(pgn);
  return match?.[1] ?? null;
}

function pgnClocks(pgn: string): number[] | null {
  const clocks = [...pgn.matchAll(/\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/g)]
    .map((match) => (Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])) * 100);
  return clocks.length > 0 ? clocks : null;
}

function timeControl(value: string | null) {
  const match = /^(\d+)(?:\+(\d+))?$/.exec(value ?? "");
  return match ? { initial: Number(match[1]), increment: Number(match[2] ?? 0) } : { initial: null, increment: null };
}

function result(raw: JsonRecord, color: "white" | "black", pgn: string): ParsedGame["result"] {
  const white = record(raw.white);
  const black = record(raw.black);
  const winner = text(color === "white" ? white.result : black.result);
  if (winner === "win") return "win";
  const loser = text(color === "white" ? black.result : white.result);
  if (loser === "win") return "loss";
  const pgnResult = pgnTag(pgn, "Result");
  if (pgnResult === "1-0") return color === "white" ? "win" : "loss";
  if (pgnResult === "0-1") return color === "black" ? "win" : "loss";
  return "draw";
}

/** Converts a public Chess.com archive game into the app's shared game shape. */
export function parseChessComGame(rawValue: unknown, forUsername: string): ParsedGame | null {
  const raw = record(rawValue);
  const pgn = text(raw.pgn);
  const white = record(raw.white);
  const black = record(raw.black);
  const whiteName = text(white.username);
  const blackName = text(black.username);
  const uuid = text(raw.uuid) ?? text(raw.url);
  if (!pgn || !whiteName || !blackName || !uuid) return null;

  const target = forUsername.trim().toLowerCase();
  const isWhite = whiteName.toLowerCase() === target;
  const isBlack = blackName.toLowerCase() === target;
  if (!isWhite && !isBlack) return null;

  try {
    const chess = new Chess();
    chess.loadPgn(pgn);
    const moves = chess.history();
    if (moves.length === 0) return null;
    const control = timeControl(text(raw.time_control) ?? pgnTag(pgn, "TimeControl"));
    const clocks = pgnClocks(pgn);
    const playerColor: "white" | "black" = isWhite ? "white" : "black";
    const opponent = isWhite ? black : white;
    return {
      id: `chesscom:${uuid}`,
      source: "chesscom",
      playerColor,
      opponentUsername: text(opponent.username) ?? "anonymous",
      opponentRating: number(opponent.rating),
      playerRating: number(isWhite ? white.rating : black.rating),
      moves,
      clocks: clocks?.length === moves.length ? clocks : null,
      clockInitialSec: control.initial,
      clockIncrementSec: control.increment,
      openingName: pgnTag(pgn, "Opening"),
      openingEco: pgnTag(pgn, "ECO"),
      result: result(raw, playerColor, pgn),
      rated: raw.rated === true,
      speed: text(raw.time_class),
      createdAt: number(raw.end_time) === null ? null : number(raw.end_time)! * 1000,
    };
  } catch {
    return null;
  }
}

export function parseChessComGames(rawGames: unknown[], username: string): ParsedGame[] {
  return rawGames.flatMap((raw) => { const game = parseChessComGame(raw, username); return game ? [game] : []; });
}
