"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type { Key } from "chessground/types";
import ChessgroundBoard from "@/components/board/ChessgroundBoard";
import type { SignatureGame } from "@/lib/signature/getSignatureGame";
import { signatureFlagByStep, signatureMoveDelay, signatureMoveGlide } from "@/lib/signature/playback";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const Board3D = dynamic(() => import("@/components/board3d/Board3D"));

function Sparkline({ plies, step }: { plies: SignatureGame["plies"]; step: number }) {
  const { path, area, zeroY, points } = useMemo(() => {
    const width = 100;
    const height = 44;
    const pad = 3;
    const values = plies.map((ply) => (ply.evalCp ?? 0) / 100); // pawns
    const min = Math.min(-1.5, ...values);
    const max = Math.max(1.5, ...values);
    const span = max - min || 1;
    const x = (index: number) => pad + (index / Math.max(1, values.length - 1)) * (width - pad * 2);
    const y = (value: number) => height - pad - ((clamp(value, min, max) - min) / span) * (height - pad * 2);
    const zeroY = y(0);
    const coords = values.map((value, index) => `${x(index).toFixed(2)},${y(value).toFixed(2)}`);
    const line = `M${coords.join(" L")}`;
    const areaPath = `${line} L${x(values.length - 1).toFixed(2)},${height - pad} L${x(0).toFixed(2)},${height - pad} Z`;
    return { path: line, area: areaPath, zeroY, points: coords.map((pair) => pair.split(",").map(Number)) };
  }, [plies]);

  const current = points[Math.min(step, points.length - 1)];
  const cp = plies[Math.min(step, plies.length - 1)]?.evalCp ?? 0;
  const tone = cp >= 0 ? "var(--baize)" : "var(--flag)";
  return <svg viewBox={`0 0 100 ${44}`} preserveAspectRatio="none" className="h-16 w-full" role="img" aria-label="Evaluation across the game">
    <line x1="0" x2="100" y1={zeroY} y2={zeroY} stroke="var(--line-strong)" strokeWidth="0.4" vectorEffect="non-scaling-stroke" />
    <path d={area} fill={tone} opacity="0.12" />
    <path d={path} fill="none" stroke={tone} strokeWidth="1" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    {current && <circle cx={current[0]} cy={current[1]} r="1.6" fill={tone} vectorEffect="non-scaling-stroke" />}
  </svg>;
}

export default function SignatureGameRender({ game }: { game: SignatureGame }) {
  const totalPlies = game.plies.length;
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [desktop3D, setDesktop3D] = useState(false);
  const finished = step >= totalPlies;

  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const update = () => setDesktop3D(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // Flag squares are sticky: once the clock flag drops it stays on the board.
  const flagByStep = useMemo(() => signatureFlagByStep(game), [game]);

  useEffect(() => {
    if (!playing || finished) return;
    const timer = window.setTimeout(() => setStep((value) => value + 1), step === 0 ? 1400 : signatureMoveDelay(game.plies[step]));
    return () => window.clearTimeout(timer);
  }, [playing, finished, step, game.plies]);

  const start = useCallback(() => {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
  }, []);

  const currentPly = step > 0 ? game.plies[step - 1] : null;
  const position = {
    fen: step === 0 ? game.startFen : game.plies[step - 1]!.fen,
    lastMove: currentPly ? [currentPly.from, currentPly.to] as [string, string] : undefined,
    flag: flagByStep[step] ?? null,
    toppled: finished ? game.toppled : null,
    moveMs: currentPly ? signatureMoveGlide(currentPly.thinkMs) : undefined,
  };

  const moveNumber = Math.ceil(step / 2);
  const playerFlags = game.plies.filter((ply) => ply.isPlayerMove && ply.flag);
  const pawnsLost = playerFlags.reduce((sum, ply) => sum + (ply.flag?.cpLoss ?? 0), 0) / 100;
  const playerThink = game.plies.filter((ply) => ply.isPlayerMove && ply.thinkMs != null).map((ply) => ply.thinkMs! / 1000);
  const avgThink = playerThink.length ? playerThink.reduce((a, b) => a + b, 0) / playerThink.length : null;
  const longestThink = playerThink.length ? Math.max(...playerThink) : null;
  const resultLabel = game.result === "win" ? "Won" : game.result === "loss" ? "Lost" : "Drawn";

  return <div className="grid items-start gap-6 wide:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] wide:gap-8">
    <figure className="board-fit wide:!ml-0 [--board-room:15rem]">
      {desktop3D ? <Board3D
        fen={position.fen}
        orientation={game.playerColor}
        lastMove={position.lastMove}
        flag={position.flag}
        toppled={position.toppled}
        moveMs={position.moveMs}
        onReady={start}
        label={step === 0
          ? `${game.openingName ?? "Game"} vs ${game.opponentUsername}, start position`
          : `${moveNumber}${step % 2 === 1 ? "." : "…"} ${currentPly?.san} vs ${game.opponentUsername}`}
      /> : <ChessgroundBoard fen={position.fen} orientation={game.playerColor} lastMove={position.lastMove as [Key, Key] | undefined} maxSize={480} />}
      <figcaption className="mt-3 flex items-center gap-3">
        <button type="button" onClick={() => {
          if (finished) { setStep(0); setPlaying(true); return; }
          setPlaying((value) => !value);
        }} aria-label={finished ? "Watch it again" : playing ? "Pause" : "Play"}
          className="press grid size-11 shrink-0 place-items-center rounded-md border border-line-strong hover:bg-ink/5">
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="currentColor">
            {finished ? <path d="M10 3.5a6.5 6.5 0 1 0 6.2 4.6l-1.9.6A4.5 4.5 0 1 1 10 5.5V9l5-4.3L10 .5z" /> : playing
              ? <path d="M5 3h3.5v14H5zM11.5 3H15v14h-3.5z" />
              : <path d="M5.5 2.5v15l12-7.5z" />}
          </svg>
        </button>
        <span className="min-w-0 flex-1">
          <span className="block">
            <span className="notation">{currentPly ? `${moveNumber}${step % 2 === 1 ? "." : "…"} ${currentPly.san}` : `${game.openingName ?? "The game"} — ${game.playerRating ?? "?"} vs ${game.opponentRating ?? "?"}`}</span>
            {currentPly?.flag && <span className="ml-2 rounded border border-flag/30 bg-flag-wash px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-flag">flag</span>}
          </span>
          <span className="block truncate text-sm text-ink-2">
            {currentPly
              ? <>
                  {currentPly.isPlayerMove ? "You" : game.opponentUsername}
                  {currentPly.thinkMs != null && <> thought <span className="notation">{(currentPly.thinkMs / 1000).toFixed(1)}s</span></>}
                  {currentPly.flag?.cpLoss != null && <> · cost <span className="notation text-flag">−{(currentPly.flag.cpLoss / 100).toFixed(1)}</span></>}
                </>
              : "Press play — the game plays itself at the speed you actually played it."}
          </span>
        </span>
        <span className="notation shrink-0 text-xs text-ink-3">{step} / {totalPlies}</span>
      </figcaption>
    </figure>

    <div className="min-w-0 space-y-5">
      <div>
        <h2 className="text-base font-semibold tracking-tight text-ink">{resultLabel} vs {game.opponentUsername}</h2>
        <p className="mt-1 text-sm leading-6 text-ink-2">
          {game.openingName ?? "A game from your archive"}
          {game.speed ? <> · {game.speed}</> : null}
          {game.clockInitialSec != null && (() => {
            const total = Math.round(game.clockInitialSec);
            return <> · {Math.floor(total / 60)}|{String(total % 60).padStart(2, "0")}{game.clockIncrementSec ? `+${game.clockIncrementSec}` : ""}</>;
          })()}
        </p>
      </div>

      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-3">Evaluation — your side</p>
          <p className="notation text-xs text-ink-3">{step}/{totalPlies}</p>
        </div>
        <Sparkline plies={game.plies} step={Math.max(0, step - 1)} />
      </div>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 wide:grid-cols-2">
        <Stat label="Flags" value={String(playerFlags.length)} tone={playerFlags.length ? "flag" : "neutral"} />
        <Stat label="Pawns lost" value={pawnsLost > 0 ? `−${pawnsLost.toFixed(1)}` : "0.0"} tone={pawnsLost > 2 ? "flag" : "neutral"} />
        <Stat label="Avg think" value={avgThink != null ? `${avgThink.toFixed(1)}s` : "—"} tone="neutral" />
        <Stat label="Longest think" value={longestThink != null ? `${longestThink.toFixed(0)}s` : "—"} tone={longestThink != null && longestThink > 30 ? "warn" : "neutral"} />
      </dl>

      <p className="text-xs leading-5 text-ink-3">
        {playerFlags.length === 0
          ? "No flagged moves — this one was clean. The pacing still tells the story."
          : <>The red flags are the moments the engine says the game turned — watch how the position slides after each one.</>}
      </p>
    </div>
  </div>;
}

function Stat({ label, value, tone }: { label: string; value: string; tone: "flag" | "warn" | "neutral" }) {
  const color = tone === "flag" ? "text-flag" : tone === "warn" ? "text-warn" : "text-ink";
  return <div className="rounded-lg border border-line bg-sheet px-3 py-2.5">
    <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-3">{label}</dt>
    <dd className={`notation mt-1 text-lg font-semibold ${color}`}>{value}</dd>
  </div>;
}
