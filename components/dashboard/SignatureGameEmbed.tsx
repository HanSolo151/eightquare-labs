"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { Key } from "chessground/types";
import ChessgroundBoard from "@/components/board/ChessgroundBoard";
import type { SignatureGame } from "@/lib/signature/getSignatureGame";
import { signatureFlagByStep, signatureMoveDelay, signatureMoveGlide } from "@/lib/signature/playback";

const LOOP_REST_MS = 4200;
const SPEEDS = [0.5, 1, 2] as const;
const Board3D = dynamic(() => import("@/components/board3d/Board3D"));

/**
 * The signature game embedded in Home — a self-playing 3D loop of the
 * player's most dramatic game, paced by their real thinking, with a
 * playback speed control.
 */
export default function SignatureGameEmbed() {
  const [game, setGame] = useState<SignatureGame | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch("/api/signature-game", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((value: { game: SignatureGame | null } | null) => {
        if (active && value?.game) setGame(value.game);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  if (!game || dismissed) return null;
  return <EmbedBoard key={game.gameId} game={game} onDismiss={() => setDismissed(true)} />;
}

function EmbedBoard({ game, onDismiss }: { game: SignatureGame; onDismiss: () => void }) {
  const totalPlies = game.plies.length;
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [desktop3D, setDesktop3D] = useState(false);
  const finished = step >= totalPlies;

  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const update = () => setDesktop3D(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const flagByStep = useMemo(() => signatureFlagByStep(game), [game]);

  useEffect(() => {
    if (!playing) return;
    if (finished) {
      const timer = window.setTimeout(() => { setStep(0); }, LOOP_REST_MS);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(
      () => setStep((value) => value + 1),
      step === 0 ? 1600 : signatureMoveDelay(game.plies[step], speed),
    );
    return () => window.clearTimeout(timer);
  }, [playing, finished, step, speed, game.plies]);

  const currentPly = step > 0 ? game.plies[step - 1] : null;
  const resultLabel = game.result === "win" ? "W" : game.result === "loss" ? "L" : "D";

  return <div className="w-full max-w-[24rem] overflow-hidden rounded-2xl border border-line bg-sheet shadow-card">
    <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
      <p className="min-w-0 truncate text-[11px] font-semibold text-ink">
        Signature game <span className="notation font-normal text-ink-3">· {resultLabel} vs {game.opponentUsername}</span>
      </p>
      <span className="flex shrink-0 items-center gap-1">
        <span className="flex overflow-hidden rounded-md border border-line" role="group" aria-label="Playback speed">
          {SPEEDS.map((value) => (
            <button key={value} type="button" onClick={() => setSpeed(value)} aria-pressed={speed === value}
              className={`px-1.5 py-0.5 text-[10px] font-semibold notation transition-colors ${speed === value ? "bg-baize text-on-baize" : "text-ink-3 hover:bg-well hover:text-ink"}`}>
              {value === 0.5 ? "½×" : `${value}×`}
            </button>
          ))}
        </span>
        <button type="button" onClick={() => setPlaying((value) => !value)} aria-label={playing ? "Pause the game" : "Play the game"}
          className="press grid size-6 place-items-center rounded-md text-ink-3 hover:bg-well hover:text-ink">
          {playing
            ? <svg aria-hidden="true" viewBox="0 0 20 20" className="size-3" fill="currentColor"><path d="M5 3h3.5v14H5zM11.5 3H15v14h-3.5z" /></svg>
            : <svg aria-hidden="true" viewBox="0 0 20 20" className="size-3" fill="currentColor"><path d="M5.5 2.5v15l12-7.5z" /></svg>}
        </button>
        <button type="button" onClick={onDismiss} aria-label="Hide signature game" className="press grid size-6 place-items-center rounded-md text-ink-3 hover:bg-well hover:text-ink">
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 5l10 10M15 5L5 15" /></svg>
        </button>
      </span>
    </div>
    {desktop3D ? <Board3D
      fen={step === 0 ? game.startFen : game.plies[step - 1]!.fen}
      orientation={game.playerColor}
      lastMove={currentPly ? [currentPly.from as import("chessground/types").Key, currentPly.to as import("chessground/types").Key] : undefined}
      flag={flagByStep[step] ?? null}
      toppled={finished ? game.toppled : null}
      moveMs={currentPly ? signatureMoveGlide(currentPly.thinkMs, speed) : undefined}
      onReady={() => setPlaying(true)}
      label={`Signature game vs ${game.opponentUsername}`}
    /> : <ChessgroundBoard
      fen={step === 0 ? game.startFen : game.plies[step - 1]!.fen}
      orientation={game.playerColor}
      lastMove={currentPly ? [currentPly.from as Key, currentPly.to as Key] : undefined}
      maxSize={384}
    />}
    <Link href="/dashboard/signature/render" className="block border-t border-line px-3 py-1.5 text-[11px] font-medium text-baize hover:bg-baize-wash/60">
      Watch the full render →
    </Link>
  </div>;
}
