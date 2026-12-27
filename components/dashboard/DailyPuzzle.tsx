"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Chess } from "chess.js";
import type { Key } from "chessground/types";
import ChessgroundBoard from "@/components/board/ChessgroundBoard";
import { evalFenMultiPv, type MultiPvLine } from "@/lib/eval/stockfishEngine";
import type { DailyPuzzle as DailyPuzzleData } from "@/lib/puzzle/getDailyPuzzle";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";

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
  return <Card variant="muted" className="p-4 sm:p-6">
    <p className="text-sm text-neutral-400">From your game with <span className="text-neutral-200">{puzzle.opponentUsername}</span>. Take a moment to read the position before moving.</p>
    <details className="group mt-3 text-xs text-neutral-500">
      <summary className="inline-flex cursor-pointer list-none items-center gap-2 hover:text-neutral-300 [&::-webkit-details-marker]:hidden">Puzzle settings <span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span></summary>
      <label className="mt-2 flex cursor-pointer items-start gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 leading-5">
        <input className="mt-1 accent-amber-300" type="checkbox" checked={acceptNearEqual} onChange={(event) => setAcceptNearEqual(event.target.checked)} disabled={solved || status === "checking" || status === "saving"} />
        Accept a strong alternative within 0.25 pawns of the top engine move
      </label>
    </details>
    <div className="mx-auto mt-4 w-full max-w-[460px]">
      <ChessgroundBoard fen={boardFen} orientation={puzzle.playerColor} interactive={interactive} turnColor={puzzle.playerColor} dests={dests} onUserMove={(from, to) => void onUserMove(from, to)} />
    </div>
    {!prepared && <p className="mt-3 min-h-5 text-center text-xs text-neutral-400" role="status">
      {prepareFailed ? "This position could not load." : "Setting up the position…"}
    </p>}
    {prepareFailed && <div className="mt-2 text-center">
      <Button type="button" onClick={() => { setPrepareFailed(false); setPrepareAttempt((attempt) => attempt + 1); }}>Retry engine</Button>
    </div>}
    <p className="mt-3 min-h-5 text-center text-xs" aria-live="polite">
      {status === "checking" && "Checking your move…"}
      {status === "saving" && "Correct. Saving progress…"}
      {status === "correct" && <span className="text-amber-200">Lovely find. This position is saved to your practice history.</span>}
      {status === "incorrect" && "The engine sees a stronger continuation. Look for a check, capture, or threat, then try again."}
      {status === "error" && "Could not save that just now. Try the move again."}
    </p>
    <div className="mt-3 flex justify-center gap-3">
      <Button type="button" onClick={() => void skip()} disabled={busySkipping || status === "checking" || status === "saving" || solved}>{busySkipping ? "Saving…" : "Try another position"}</Button>
    </div>
  </Card>;
}
