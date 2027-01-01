"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import Board3D from "./Board3D";

// Morphy against the Duke of Brunswick and Count Isouard, Paris 1858,
// from the position before Black's ninth move.
const START_FEN = "rn2kb1r/pp2qppp/2p2n2/4p1B1/2B1P3/1QN5/PPP2PPP/R3K2R b KQkq - 1 9";
const MOVES = ["b5", "Nxb5", "cxb5", "Bxb5+", "Nbd7", "O-O-O", "Rd8", "Rxd7", "Rxd7", "Rd1", "Qe6", "Bxd7+", "Nxd7", "Qb8+", "Nxb8", "Rd8#"];
const NOTES: Record<number, string> = {
  1: "The move Black would take back.",
  2: "White gives a knight for the open board.",
  8: "Then a rook.",
  14: "Then the queen.",
  16: "Mate, eight moves after the mistake.",
};
const STEP_MS = 1500;

export default function OperaGame() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const finished = step === MOVES.length;

  const positions = useMemo(() => {
    const chess = new Chess(START_FEN);
    const list: { fen: string; label: string; lastMove?: [string, string] }[] = [{ fen: chess.fen(), label: "" }];
    for (const san of MOVES) {
      const number = chess.moveNumber();
      const dots = chess.turn() === "b" ? "…" : ". ";
      const move = chess.move(san);
      list.push({ fen: chess.fen(), label: `${number}${dots}${san}`, lastMove: [move.from, move.to] });
    }
    return list;
  }, []);
  const position = positions[step]!;
  const note = NOTES[step] ?? NOTES[Object.keys(NOTES).map(Number).filter((key) => key <= step).pop() ?? 0];

  const start = useCallback(() => {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
  }, []);

  useEffect(() => {
    if (!playing || finished) return;
    const timer = window.setTimeout(() => setStep((value) => value + 1), step === 1 ? STEP_MS * 1.7 : STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, finished, step]);

  const running = playing && !finished;
  return <figure className="board-fit wide:!ml-auto [--board-room:14rem]">
    <Board3D fen={position.fen} orientation="black" lastMove={position.lastMove} flag={step >= 1 ? "b5" : null} toppled={finished ? "black" : null}
      onReady={start} label={step === 0 ? "Morphy's Opera Game before Black's ninth move" : `Morphy's Opera Game after ${position.label}`} />
    <figcaption className="mt-2 flex items-center gap-3">
      <button type="button" onClick={() => { if (finished) setStep(0); setPlaying(finished || !playing); }} aria-label={finished ? "Play the game again" : running ? "Pause the game" : "Play the game"}
        className="press grid size-11 shrink-0 place-items-center rounded-md border border-line-strong hover:bg-ink/5">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="currentColor">
          {running ? <path d="M5 3h3.5v14H5zM11.5 3H15v14h-3.5z" /> : finished ? <path d="M10 3.5a6.5 6.5 0 1 0 6.2 4.6l-1.9.6A4.5 4.5 0 1 1 10 5.5V9l5-4.3L10 .5z" /> : <path d="M5.5 2.5v15l12-7.5z" />}
        </svg>
      </button>
      <span className="min-w-0 flex-1 text-sm">
        <span className="block"><span className="notation">{position.label || "Paris, 1858"}</span></span>
        <span className="block text-ink-2">{note ?? "Black to move. Watch what happens next."}</span>
      </span>
      <span className="notation shrink-0 text-xs text-ink-3">{step} / {MOVES.length}</span>
    </figcaption>
  </figure>;
}
