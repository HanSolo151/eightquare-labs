"use client";

import { useEffect, useRef, useState } from "react";
import type { Key } from "chessground/types";
import ChessgroundBoard from "@/components/board/ChessgroundBoard";
import type { BoardEngine, BoardState } from "./engine";

/**
 * The 3D board. The flat board stays in place until the first 3D frame is
 * ready, and for good when WebGL is missing, so a position is always visible.
 */
export default function Board3D({ fen, orientation, lastMove, flag, toppled, moveMs, label, onReady }: BoardState & { label: string; onReady?: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<BoardEngine | null>(null);
  const [ready, setReady] = useState(false);
  const stateRef = useRef<BoardState>({ fen, orientation, lastMove, flag, toppled, moveMs });
  const onReadyRef = useRef(onReady);
  const moveKey = lastMove?.join("");

  useEffect(() => { onReadyRef.current = onReady; }, [onReady]);

  useEffect(() => {
    let active = true;
    void import("./engine").then(({ BoardEngine: Engine }) => {
      if (!active || !canvasRef.current || !hostRef.current) return;
      const engine = new Engine(canvasRef.current, hostRef.current);
      engineRef.current = engine;
      engine.setState(stateRef.current);
      setReady(true);
      onReadyRef.current?.();
    }).catch((error: unknown) => {
      console.warn("3D board unavailable, showing the flat board instead.", error);
    });
    return () => {
      active = false;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const from = moveKey?.slice(0, 2);
    const to = moveKey?.slice(2, 4);
    const next: BoardState = { fen, orientation, flag, toppled, moveMs, lastMove: from && to ? [from, to] : undefined };
    stateRef.current = next;
    engineRef.current?.setState(next);
  }, [fen, orientation, moveKey, flag, toppled, moveMs]);

  return <div ref={hostRef} className="relative aspect-square w-full">
    {!ready && <div className="absolute inset-0 overflow-hidden rounded-lg"><ChessgroundBoard fen={fen} orientation={orientation} lastMove={lastMove as [Key, Key] | undefined} /></div>}
    <canvas ref={canvasRef} role="img" aria-label={label} className={`absolute inset-0 h-full w-full cursor-grab transition-opacity duration-300 active:cursor-grabbing ${ready ? "opacity-100" : "opacity-0"}`} />
  </div>;
}
