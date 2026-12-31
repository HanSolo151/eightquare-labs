"use client";

import { useMemo } from "react";
import { Chess } from "chess.js";
import type { EvalPoint } from "@/types";
import Card from "@/components/ui/Card";

// Per-ply decision cost for the account holder, derived from saved evals:
// cpBefore - cpAfter on the mover's perspective (positive = the position got
// worse for the mover). Mate scores collapse to the blunder/good buckets.
const GOOD_CP = 30;
const INACCURACY_CP = 80;
const MISTAKE_CP = 160;

type Segment =
  | { kind: "opponent" }
  | { kind: "unknown" }
  | { kind: "match" }
  | { kind: "good" }
  | { kind: "inaccuracy" }
  | { kind: "mistake" }
  | { kind: "blunder" };

const SEGMENT_CLASS: Record<Segment["kind"], string> = {
  opponent: "bg-panel",
  unknown: "bg-card",
  match: "bg-pos",
  good: "bg-pos/50",
  inaccuracy: "bg-gold",
  mistake: "bg-gold-ink",
  blunder: "bg-neg",
};

const LEGEND: { kind: Segment["kind"]; label: string }[] = [
  { kind: "match", label: "Engine best" },
  { kind: "good", label: "Good" },
  { kind: "inaccuracy", label: "Inaccuracy" },
  { kind: "mistake", label: "Mistake" },
  { kind: "blunder", label: "Blunder" },
];

function uciForMoves(moves: string[]): (string | null)[] {
  const chess = new Chess();
  return moves.map((san) => {
    try {
      const move = chess.move(san);
      return move ? `${move.from}${move.to}${move.promotion ?? ""}`.toLowerCase() : null;
    } catch {
      return null;
    }
  });
}

export default function GameQualityBar({
  moves,
  evalPoints,
  playerColor,
  selectedPly,
  onJump,
}: {
  moves: string[];
  evalPoints: EvalPoint[];
  playerColor: "white" | "black";
  selectedPly: number;
  onJump: (ply: number) => void;
}) {
  const { segments, stats } = useMemo(() => {
    const evalByPly = new Map(evalPoints.map((point) => [point.ply, point]));
    const uciByPly = uciForMoves(moves);
    const segments: Segment[] = moves.map((_, ply) => {
      const isPlayerPly = (ply % 2 === 0) === (playerColor === "white");
      if (!isPlayerPly) return { kind: "opponent" };
      const point = evalByPly.get(ply);
      if (!point || point.depth < 10) return { kind: "unknown" };
      if (point.mateAfter !== null && point.mateAfter < 0) return { kind: "blunder" };
      if (point.mateAfter !== null && point.mateAfter > 0) return { kind: "match" };
      const best = point.bestMoveUci;
      const uci = uciByPly[ply];
      if (best && uci && uci === best.toLowerCase()) return { kind: "match" };
      if (point.cpBefore === null || point.cpAfter === null) return { kind: "unknown" };
      const cost = point.cpBefore - point.cpAfter;
      if (!Number.isFinite(cost)) return { kind: "unknown" };
      if (cost <= GOOD_CP) return { kind: "good" };
      if (cost <= INACCURACY_CP) return { kind: "inaccuracy" };
      if (cost <= MISTAKE_CP) return { kind: "mistake" };
      return { kind: "blunder" };
    });
    const playerSegments = segments.filter((segment) => segment.kind !== "opponent" && segment.kind !== "unknown");
    const blunders = segments.filter((segment) => segment.kind === "blunder").length;
    const matches = segments.filter((segment) => segment.kind === "match").length;
    const clean = segments.filter((segment) => segment.kind === "match" || segment.kind === "good").length;
    const accuracy = playerSegments.length > 0 ? Math.round((100 * clean) / playerSegments.length) : null;
    return { segments, stats: { evaluated: playerSegments.length, blunders, matches, accuracy } };
  }, [moves, evalPoints, playerColor]);

  if (moves.length === 0) return null;

  return (
    <Card aria-label="Per-move decision quality" className="p-3">
      <div className="mb-2 flex items-baseline justify-between gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-mute">
        <span>Your decisions</span>
        <span className="normal-case tracking-normal">
          {stats.evaluated > 0
            ? `${stats.accuracy}% accurate · ${stats.matches} engine-best · ${stats.blunders} ${stats.blunders === 1 ? "blunder" : "blunders"}`
            : "Not enough evaluation depth yet"}
        </span>
      </div>
      <div className="flex h-4 gap-px" role="group" aria-label="Decision quality per move">
        {segments.map((segment, ply) => (
          <button
            key={ply}
            type="button"
            onClick={() => onJump(ply)}
            aria-label={`Move ${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? ". White" : "... Black"} — ${segment.kind}`}
            title={`Move ${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? "." : "..."} ${moves[ply] ?? ""} · ${segment.kind}`}
            className={`min-w-0 flex-1 rounded-[2px] transition-opacity ${SEGMENT_CLASS[segment.kind]} ${selectedPly === ply ? "opacity-100 ring-1 ring-ink" : "opacity-80 hover:opacity-100"}`}
          />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {LEGEND.map(({ kind, label }) => (
          <span key={kind} className="flex items-center gap-1.5 text-[9px] text-mute">
            <span className={`inline-block h-2 w-2 rounded-[2px] ${SEGMENT_CLASS[kind]}`} aria-hidden="true" />
            {label}
          </span>
        ))}
        <span className="flex items-center gap-1.5 text-[9px] text-mute">
          <span className="inline-block h-2 w-2 rounded-[2px] bg-panel ring-1 ring-line" aria-hidden="true" />
          Opponent
        </span>
      </div>
    </Card>
  );
}
