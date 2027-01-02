"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Chess } from "chess.js";
import type { Key } from "chessground/types";
import ChessgroundBoard from "@/components/board/ChessgroundBoard";
import { evalFenMultiPv, type MultiPvLine } from "@/lib/eval/stockfishEngine";
import type { DailyPuzzle as DailyPuzzleData } from "@/lib/puzzle/getDailyPuzzle";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import { trackClient } from "@/lib/analytics/client";

type Status = "idle" | "checking" | "saving" | "correct" | "incorrect" | "error";
const DAILY_PUZZLE_NEAR_EQUAL_CP = 25;

export default function DailyPuzzle({ puzzle }: { puzzle: DailyPuzzleData }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [boardFen, setBoardFen] = useState(puzzle.fenBefore);
  const [solved, setSolved] = useState(false);
  const [busySkipping, setBusySkipping] = useState(false);
  const [acceptNearEqual, setAcceptNearEqual] = useState(false);
  const [prepared, setPrepared] = useState(false);
  const [prepareFailed, setPrepareFailed] = useState(false);
  const [preparedLines, setPreparedLines] = useState<MultiPvLine[] | null>(null);
  const [prepareAttempt, setPrepareAttempt] = useState(0);
  const started = useRef(false);

  // Start the depth-16 MultiPV search as soon as this puzzle mounts, so a move
  // joins the prepared result instead of starting a search after the click.
  useEffect(() => {
    let active = true;
    void evalFenMultiPv(puzzle.fenBefore, 5).then((lines) => {
      if (active) {
        setPreparedLines(lines);
        setPrepared(true);
      }
    }).catch((error: unknown) => {
      console.error("Daily puzzle engine preparation failed:", error);
      if (active) setPrepareFailed(true);
    });
    return () => { active = false; };
  }, [puzzle.fenBefore, prepareAttempt]);
  const dests = useMemo(() => {
    const chess = new Chess(boardFen);
    const map = new Map<Key, Key[]>();
    for (const move of chess.moves({ verbose: true })) {
      const from = move.from as Key;
      map.set(from, [...(map.get(from) ?? []), move.to as Key]);
    }
    return map;
  }, [boardFen]);

  async function onUserMove(from: Key, to: Key) {
    if (!prepared || status === "checking" || status === "saving" || busySkipping || solved) return;
    const chess = new Chess(puzzle.fenBefore);
    let move;
    try { move = chess.move({ from, to, promotion: "q" }); } catch { return; }
    if (!move) return;
    if (!started.current) {
      started.current = true;
      void trackClient("daily_puzzle.started", { gameId: puzzle.gameId, ply: puzzle.ply });
    }
    const playedUci = move.from + move.to + (move.promotion ?? "");
    setBoardFen(chess.fen());
    setStatus("checking");
    try {
      const lines = preparedLines ?? await evalFenMultiPv(puzzle.fenBefore, 5);
      const best = lines.find((line) => line.multipv === 1) ?? lines[0];
      const isTopMove = best?.uci === playedUci;
      const isNearEqual = acceptNearEqual && best?.cp !== null && best?.cp !== undefined && lines.some((line) =>
        line.uci === playedUci && line.cp !== null && line.cp !== undefined &&
        best.cp! - line.cp <= DAILY_PUZZLE_NEAR_EQUAL_CP
      );
      if (!isTopMove && !isNearEqual) {
        setBoardFen(puzzle.fenBefore);
        setStatus("incorrect");
        return;
      }
      setStatus("saving");
      const response = await fetch("/api/puzzle/solve", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: puzzle.gameId, ply: puzzle.ply }),
      });
      if (!response.ok) throw new Error("The correct move could not be saved. Please retry.");
      setSolved(true);
      setStatus("correct");
    } catch (error) {
      setBoardFen(puzzle.fenBefore);
      setStatus("error");
      console.error("Daily puzzle check/save failed:", error);
    }
  }

  async function skip() {
    setBusySkipping(true);
    try {
      const response = await fetch("/api/puzzle/skip", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: puzzle.gameId, ply: puzzle.ply }),
      });
      if (!response.ok) throw new Error("Could not save this skip. Try again.");
      router.refresh();
    } catch (error) {
      setStatus("error");
      console.error("Daily puzzle skip failed:", error);
    } finally {
      setBusySkipping(false);
    }
  }

  const interactive = prepared && !solved && status !== "checking" && status !== "saving" && !busySkipping;
  return <Card variant="default" className="overflow-hidden p-0">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-well/55 px-4 py-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 rounded-full border border-line-strong ${puzzle.playerColor === "white" ? "bg-white" : "bg-[#1b201d]"}`}
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">vs {puzzle.opponentUsername}</p>
          <p className="text-[11px] text-ink-3 capitalize">{puzzle.playerColor} to move · Find the strongest continuation{puzzle.tacticalSeed ? " · Tactical review" : ""}</p>
        </div>
      </div>
      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] ${
        solved
          ? "border-baize/30 bg-baize-wash text-baize"
          : prepared
            ? "border-line-strong/40 bg-sheet text-ink-2"
            : "border-line bg-sheet/60 text-ink-3"
      }`}>
        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${solved ? "bg-baize" : prepared ? "bg-baize animate-pulse" : "bg-ink-3"}`} />
        {solved ? "Solved" : prepared ? "Ready" : prepareFailed ? "Offline" : "Loading"}
      </span>
    </div>

    <div className="bg-baize-felt/60 px-4 py-5 sm:px-6 sm:py-6">
      <div className="board-frame mx-auto w-full max-w-[460px] overflow-hidden rounded-lg p-1.5">
        <ChessgroundBoard fen={boardFen} orientation={puzzle.playerColor} interactive={interactive} turnColor={puzzle.playerColor} dests={dests} onUserMove={(from, to) => void onUserMove(from, to)} />
      </div>
      <div className="mx-auto mt-3 max-w-[460px] text-center">
        {!prepared && (
          <p className="min-h-5 text-xs text-ink-3" role="status">
            {prepareFailed ? "This position could not load." : "Setting up Stockfish for this position…"}
          </p>
        )}
        {prepareFailed && (
          <Button type="button" size="sm" className="mt-2" onClick={() => { setPrepareFailed(false); setPrepareAttempt((attempt) => attempt + 1); }}>Retry engine</Button>
        )}
        {status !== "idle" && (
          <p className={`mt-2 inline-flex rounded-lg border px-3 py-1.5 text-xs font-medium ${
            status === "correct"
              ? "border-baize/30 bg-baize-wash text-baize"
              : status === "incorrect" || status === "error"
                ? "border-flag/30 bg-flag-wash text-flag"
                : "border-line bg-sheet text-ink-2"
          }`} aria-live="polite">
            {status === "checking" && "Checking your move…"}
            {status === "saving" && "Correct. Saving progress…"}
            {status === "correct" && "Sharp find — saved to your practice history."}
            {status === "incorrect" && "Stronger move exists. Look for a check, capture, or threat."}
            {status === "error" && "Could not save that just now. Try the move again."}
          </p>
        )}
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-sheet px-4 py-3 sm:px-5">
      <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-2">
        <input type="checkbox" checked={acceptNearEqual} onChange={(event) => setAcceptNearEqual(event.target.checked)} disabled={solved || status === "checking" || status === "saving"} />
        <span>Accept within 0.25 pawns of top move</span>
      </label>
      <Button type="button" variant="secondary" size="sm" onClick={() => void skip()} disabled={busySkipping || status === "checking" || status === "saving" || solved}>
        {busySkipping ? "Loading…" : "Next position →"}
      </Button>
    </div>
  </Card>;
}
