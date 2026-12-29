"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Chess } from "chess.js";
import type { Key } from "chessground/types";
import ChessgroundBoard from "./ChessgroundBoard";
import GameReplay from "./GameReplay";
import NearMisses from "./NearMisses";
import PositionSpar from "./PositionSpar";
import { useMaiaWorker } from "@/lib/maia/useMaiaWorker";
import { rerankMoves } from "@/lib/maia/rerank";
import { evalFen, evalFenMultiPv, type EvalResult } from "@/lib/eval/stockfishEngine";
import type { OpponentFeatures } from "@/lib/lichess/opponentFeatures";
import type { GhostMoment } from "@/lib/ghost/getGhostMoment";
import type { NearMissItem } from "@/lib/ghost/getNearMisses";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/ui/PageHeader";
import Pill from "@/components/ui/Pill";
import { generateEngineBaseline, generateMaiaVsEngine } from "@/lib/ghost/generateProgression";
import { getCachedProgression, putCachedProgression, type CachedProgression, type ProgressionLine } from "@/lib/ghost/progressionCache";

type ProgressionContent = Omit<CachedProgression, "key" | "version" | "generatedAt">;

const NEUTRAL_FEATURES: OpponentFeatures = {
  username: "", gamesAnalyzed: 0, mostCommonOpenings: [], queenTradeRate: 0.5,
  aggressionIndex: 0.5, avgRating: null, fetchedAt: 0,
};

interface ReplayLine {
  label: string;
  san: string | null;
  fen: string | null;
  detail: string | null;
  playerEval: PlayerPerspectiveEval | null;
  from?: Key;
  to?: Key;
}

interface PlayerPerspectiveEval {
  cp: number | null;
  mate: number | null;
}

function MoveNavigation({
  currentPly,
  totalPlies,
  movingColor,
  onNavigate,
  className = "",
}: {
  currentPly: number;
  totalPlies: number;
  movingColor: string;
  onNavigate: (ply: number) => void;
  className?: string;
}) {
  return <Card as="nav" aria-label="Game move navigation" className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-2 py-2 sm:px-3 ${className}`}>
    <span className="min-w-0 font-mono text-[11px] leading-5 text-neutral-300 sm:text-xs">
      {currentPly === totalPlies ? "Game end" : `Move ${Math.floor(currentPly / 2) + 1} · ${movingColor} to move`}
      <span className="ml-1 text-neutral-500">({currentPly}/{totalPlies})</span>
    </span>
    <span className="flex items-center gap-1.5">
      <Button type="button" variant="secondary" size="sm" className="min-h-10 gap-1.5 px-2.5 text-xs" onClick={() => onNavigate(Math.max(0, currentPly - 1))} disabled={currentPly === 0} aria-label="Previous move">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none"><path d="M16 10H4m0 0 5-5m-5 5 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span>Previous</span>
      </Button>
      <Button type="button" variant="secondary" size="sm" className="min-h-10 gap-1.5 px-2.5 text-xs" onClick={() => onNavigate(Math.min(totalPlies, currentPly + 1))} disabled={currentPly >= totalPlies} aria-label="Next move">
        <span>Next</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none"><path d="M4 10h12m0 0-5-5m5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </Button>
    </span>
  </Card>;
}

function MoveGuide({ currentSan, predictionsAgree }: { currentSan: string | null; predictionsAgree: boolean }) {
  return <Card variant="muted" className="p-3">
    <p className="text-xs uppercase tracking-[0.16em] text-neutral-500">Move guide</p>
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-neutral-300">
      <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-sky-400" />Blue ? Stockfish</span>
      <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-pink-400" />Pink ? Maia</span>
    </div>
    <p className="mt-2 text-xs text-neutral-500">Played: {currentSan ?? "no move"}{predictionsAgree ? " ? both predictions agree" : ""}</p>
  </Card>;
}

function PredictionPanel({
  label,
  san,
  evaluation,
  tone,
}: {
  label: string;
  san: string | null;
  evaluation: PlayerPerspectiveEval | null;
  tone: "sky" | "amber";
}) {
  const accent = tone === "sky"
    ? { label: "text-sky-300", border: "border-t-sky-400/60" }
    : { label: "text-amber-200", border: "border-t-amber-300/60" };
  return <Card variant="muted" className={`flex min-h-[180px] flex-col justify-center border-t-2 p-5 ${accent.border}`}>
    <p className={`text-xs font-medium uppercase tracking-[0.16em] ${accent.label}`}>{label}</p>
    <p className="mt-3 font-mono text-3xl font-semibold tracking-tight text-white">{san ?? "Unavailable"}</p>
    <p className="mt-3 border-t border-white/10 pt-3 text-xs leading-5 text-neutral-400">Resulting position: <span className="text-neutral-200">{formatPlayerEval(evaluation)}</span></p>
  </Card>;
}

function playerPerspectiveEval(result: EvalResult | null, fen: string, playerColor: "white" | "black"): PlayerPerspectiveEval | null {
  if (!result || (result.cp === null && result.mate === null)) return null;
  const turn = fen.split(" ")[1] === "b" ? "black" : "white";
  const sign = turn === playerColor ? 1 : -1;
  return {
    cp: result.cp === null ? null : result.cp * sign,
    mate: result.mate === null ? null : result.mate * sign,
  };
}

function formatPlayerEval(score: PlayerPerspectiveEval | null): string {
  if (!score) return "Evaluation unavailable";
  if (score.mate !== null) {
    if (score.mate === 0) return "Checkmate position";
    return `Mate in ${Math.abs(score.mate)} ${score.mate > 0 ? "for you" : "against you"}`;
  }
  if (score.cp === null) return "Evaluation unavailable";
  const pawns = score.cp / 100;
  return `${pawns > 0 ? "+" : ""}${pawns.toFixed(2)} pawns for you`;
}

function comparePlayerEvals(played: PlayerPerspectiveEval | null, engine: PlayerPerspectiveEval | null): string {
  if (!played || !engine) return "Played-vs-Stockfish comparison unavailable.";
  if (played.mate !== null || engine.mate !== null) {
    return "Mate score present; a centipawn delta would be misleading. Compare the normalized mate results above.";
  }
  if (played.cp === null || engine.cp === null) return "Played-vs-Stockfish comparison unavailable.";
  const delta = engine.cp - played.cp;
  if (Math.abs(delta) < 5) return "Stockfish and your move have nearly the same resulting evaluation.";
  return delta > 0
    ? `Stockfish's move improves the resulting evaluation by ${(delta / 100).toFixed(2)} pawns.`
    : `Your move's resulting evaluation is ${(-delta / 100).toFixed(2)} pawns better at this search depth.`;
}

type BoardSquare = Key;

function lineFromUci(fenBefore: string, uci: string | null): { san: string; fen: string; from: BoardSquare; to: BoardSquare } | null {
  if (!uci || uci.length < 4) return null;
  const chess = new Chess(fenBefore);
  try {
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
    return move ? { san: move.san, fen: chess.fen(), from: move.from as BoardSquare, to: move.to as BoardSquare } : null;
  } catch {
    return null;
  }
}

function replayLine(fenBefore: string, san: string): string | null {
  const chess = new Chess(fenBefore);
  try { return chess.move(san) ? chess.fen() : null; } catch { return null; }
}

function lineFromSan(fenBefore: string, san: string): { fen: string; from: BoardSquare; to: BoardSquare } | null {
  const chess = new Chess(fenBefore);
  try {
    const move = chess.move(san);
    return move ? { fen: chess.fen(), from: move.from as BoardSquare, to: move.to as BoardSquare } : null;
  } catch { return null; }
}

function positionAtPly(moves: string[], ply: number): { fen: string; invalidPly: number | null } {
  const chess = new Chess();
  for (let index = 0; index < ply; index++) {
    try {
      if (!chess.move(moves[index])) return { fen: chess.fen(), invalidPly: index };
    } catch { return { fen: chess.fen(), invalidPly: index }; }
  }
  return { fen: chess.fen(), invalidPly: null };
}

function continuationPlyLabel(startingFen: string, ply: number, playerColor: "white" | "black") {
  const fields = startingFen.split(" ");
  let fullmove = Number.parseInt(fields[5] ?? "1", 10) || 1;
  let color: "white" | "black" = fields[1] === "b" ? "black" : "white";
  for (let index = 0; index < ply; index++) {
    if (color === "black") fullmove++;
    color = color === "white" ? "black" : "white";
  }
  return `${fullmove}${color === "black" ? "..." : "."} ${color === playerColor ? "You" : "Opponent"}`;
}

export default function GhostReplay({ moment, nearMisses, showPageHeader = false, startHref }: { moment: GhostMoment; nearMisses: NearMissItem[]; showPageHeader?: boolean; startHref?: string }) {
  const { infer } = useMaiaWorker(true);
  const [lines, setLines] = useState<ReplayLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSpar, setShowSpar] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [autopsyOpen, setAutopsyOpen] = useState(false);
  const [progression, setProgression] = useState<ProgressionContent | null>(null);
  const [progressionStage, setProgressionStage] = useState<string | null>(null);
  const [progressionError, setProgressionError] = useState<string | null>(null);
  const [progressionNotice, setProgressionNotice] = useState<string | null>(null);
  const [progressionFeedbackKey, setProgressionFeedbackKey] = useState<string | null>(null);
  const [activeProgressionLine, setActiveProgressionLine] = useState<ProgressionLine | null>(null);
  const [sparFromProgressionFen, setSparFromProgressionFen] = useState<string | null>(null);
  const [layoutMode, setLayoutMode] = useState<"centered" | "right">("centered");
  const progressionRequestRef = useRef(0);
  // Continuations generate automatically for the current position (cache
  // hit or fresh Stockfish+Maia run); the button remains for forced
  // regeneration only.
  const continuationRequestedRef = useRef(true);
  const [currentPly, setCurrentPly] = useState(moment.ply);
  const { fen: currentFen, invalidPly } = useMemo(() => positionAtPly(moment.moves, currentPly), [moment.moves, currentPly]);
  const currentSan = moment.moves[currentPly] ?? null;
  const isGameFinished = currentPly >= moment.moves.length;
  const predictionsAgree = Boolean(lines?.[1]?.san && lines[1].san === lines[2]?.san);
  const movingColor = currentFen.split(" ")[1] === "b" ? "black" : "white";
  const maiaRating = movingColor === moment.playerColor ? moment.playerRating : moment.opponentRating;
  const opponentRating = movingColor === moment.playerColor ? moment.opponentRating : moment.playerRating;
  const continuationPositionKey = `${moment.gameId}:${currentPly}:${currentFen}:${maiaRating ?? "default"}`;
  const showProgressionFeedback = progressionFeedbackKey === continuationPositionKey;
  const currentProgressionStage = showProgressionFeedback ? progressionStage : null;
  const currentProgressionError = showProgressionFeedback ? progressionError : null;
  const currentProgressionNotice = showProgressionFeedback ? progressionNotice : null;
  const visibleProgression = progression?.ply === currentPly && progression.startingFen === currentFen ? progression : null;

  function navigateToPly(ply: number) {
    setActiveProgressionLine(null);
    setCurrentPly(ply);
  }

  useEffect(() => () => { progressionRequestRef.current++; }, []);

  const generateContinuation = useCallback(async (force = false) => {
    if (currentPly >= moment.moves.length || new Chess(currentFen).isGameOver()) return;
    const request = ++progressionRequestRef.current;
    const startingPly = currentPly;
    const startingFen = currentFen;
    const predictedColor = movingColor;
    const predictedRating = maiaRating;
    const otherRating = opponentRating;
    setProgressionFeedbackKey(continuationPositionKey);
    setProgressionStage(force ? "Regenerating the continuation…" : "Checking this browser for a saved continuation…");
    setProgressionError(null);
    setProgressionNotice(null);
    try {
      const cached = force ? null : await getCachedProgression(moment.gameId, startingPly).catch(() => null);
      if (request !== progressionRequestRef.current) return;
      if (cached && cached.startingFen === startingFen && cached.userRating === predictedRating) {
        setProgression(cached);
        setProgressionNotice("Loaded from this browser’s saved continuations.");
        setProgressionStage(null);
        return;
      }

      setProgression(null);
      setProgressionStage("Generating Stockfish baseline…");
      const engineLine = await generateEngineBaseline(startingFen, moment.playerColor);
      if (request !== progressionRequestRef.current) return;
      setProgressionStage("Generating Maia prediction and Stockfish replies…");
      const maiaLine = await generateMaiaVsEngine(
        startingFen,
        predictedColor,
        predictedRating,
        otherRating,
        infer,
        moment.playerColor,
      );
      if (request !== progressionRequestRef.current) return;

      const generated = {
        gameId: moment.gameId,
        ply: startingPly,
        startingFen,
        userRating: predictedRating,
        lines: [engineLine, maiaLine] as [ProgressionLine, ProgressionLine],
      };
      setProgression(generated);
      setProgressionStage("Saving this continuation on this device…");
      try {
        await putCachedProgression(generated);
        setProgressionNotice("Saved in this browser. Continuations do not sync across devices.");
      } catch {
        setProgressionNotice("Continuation generated, but this browser could not save a local copy.");
      }
      if (request === progressionRequestRef.current) setProgressionStage(null);
    } catch (err) {
      if (request !== progressionRequestRef.current) return;
      setProgressionError(err instanceof Error ? err.message : "Could not generate a continuation.");
      setProgressionStage(null);
    }
  }, [continuationPositionKey, currentFen, currentPly, infer, maiaRating, moment.gameId, moment.moves.length, moment.playerColor, movingColor, opponentRating]);

  useEffect(() => {
    const request = ++progressionRequestRef.current;
    let cancelled = false;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    if (currentPly >= moment.moves.length || new Chess(currentFen).isGameOver()) return () => { cancelled = true; };

    void getCachedProgression(moment.gameId, currentPly).then((cached) => {
      if (cancelled || request !== progressionRequestRef.current) return;
      if (cached && cached.startingFen === currentFen && cached.userRating === maiaRating) {
        setProgression(cached);
        setProgressionFeedbackKey(continuationPositionKey);
        setProgressionStage(null);
        setProgressionError(null);
        setProgressionNotice("Loaded from this browser’s saved continuations.");
      } else if (continuationRequestedRef.current) {
        debounceTimer = setTimeout(() => {
          if (!cancelled && request === progressionRequestRef.current) void generateContinuation(false);
        }, 250);
      }
    }).catch(() => {
      if (!cancelled && request === progressionRequestRef.current && continuationRequestedRef.current) {
        debounceTimer = setTimeout(() => {
          if (!cancelled && request === progressionRequestRef.current) void generateContinuation(false);
        }, 250);
      }
    });
    return () => {
      cancelled = true;
      if (debounceTimer) clearTimeout(debounceTimer);
    };
  }, [continuationPositionKey, currentFen, currentPly, generateContinuation, maiaRating, moment.gameId, moment.moves.length]);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setLines(null);
      setError(null);
      if (currentPly >= moment.moves.length) return;
      const maiaPromise = infer(currentFen, maiaRating, opponentRating).then((inference) =>
        rerankMoves({ fen: currentFen, logitsMaia: inference.logitsMaia, opponentFeatures: NEUTRAL_FEATURES })
      );
      const [stockfishResult, maiaResult] = await Promise.allSettled([
        evalFenMultiPv(currentFen, 1),
        maiaPromise,
      ]);
      if (cancelled) return;

      const playedFen = currentSan ? replayLine(currentFen, currentSan) : null;
      const playedMove = currentSan ? lineFromSan(currentFen, currentSan) : null;
      const stockfish = stockfishResult.status === "fulfilled" ? stockfishResult.value[0] : null;
      const sfMove = lineFromUci(currentFen, stockfish?.uci ?? null);
      const maia = maiaResult.status === "fulfilled" ? maiaResult.value.baseTopMove : null;
      const maiaMove = lineFromUci(currentFen, maia?.uci ?? null);
      const issues = [
        stockfishResult.status === "rejected" ? "Stockfish unavailable" : null,
        maiaResult.status === "rejected"
          ? `Maia unavailable: ${maiaResult.reason instanceof Error ? maiaResult.reason.message : String(maiaResult.reason)}`
          : null,
      ].filter(Boolean).join("; ");
      const positionFens = [playedFen, sfMove?.fen ?? null, maiaMove?.fen ?? null];
      const positionEvals = await Promise.allSettled([
        positionFens[0] ? evalFen(positionFens[0]) : Promise.resolve(null),
        positionFens[1] ? evalFen(positionFens[1]) : Promise.resolve(null),
        positionFens[2] ? evalFen(positionFens[2]) : Promise.resolve(null),
      ]);
      if (cancelled) return;
      const scoreAt = (index: number) => {
        const result = positionEvals[index];
        const fen = positionFens[index];
        return fen && result.status === "fulfilled"
          ? playerPerspectiveEval(result.value, fen, moment.playerColor)
          : null;
      };
      const playedEval = scoreAt(0);
      const stockfishEval = scoreAt(1);
      const maiaEval = scoreAt(2);
      setLines([
        { label: "You", san: currentSan, fen: playedFen, playerEval: playedEval, detail: `Stockfish after move: ${formatPlayerEval(playedEval)}.${currentPly === moment.ply ? ` ${moment.cpLoss === null ? "Saved analysis recorded a forced-mate evaluation change." : `Saved analysis recorded ${Math.round(moment.cpLoss)} cp loss.`}` : ""}`, from: playedMove?.from, to: playedMove?.to },
        { label: "Stockfish", san: sfMove?.san ?? null, fen: sfMove?.fen ?? null, playerEval: stockfishEval, detail: `Stockfish after move: ${formatPlayerEval(stockfishEval)}.`, from: sfMove?.from, to: sfMove?.to },
        { label: `A typical ${maiaRating ?? "unknown"}-rated player`, san: maiaMove?.san ?? null, fen: maiaMove?.fen ?? null, playerEval: maiaEval, detail: maia ? `Base Maia predicts this move; Stockfish after the predicted move: ${formatPlayerEval(maiaEval)}.` : issues || "No legal Maia choice available", from: maiaMove?.from, to: maiaMove?.to },
      ]);
      if (playedEval && stockfishEval) {
        setLines((current) => current?.map((line, index) => index === 0
          ? { ...line, detail: `${line.detail} ${comparePlayerEvals(playedEval, stockfishEval)}` }
          : line) ?? current);
      }
      const unavailableEvaluations = positionEvals.some((result, index) =>
        positionFens[index] !== null && result.status === "rejected"
      );
      const visibleIssues = [issues, unavailableEvaluations ? "One or more resulting-position evaluations are unavailable" : null]
        .filter(Boolean).join("; ");
      if (visibleIssues) setError(visibleIssues);
    }

    void run().catch((err: unknown) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Ghost replay failed to load.");
    });
    return () => { cancelled = true; };
  }, [moment, infer, currentFen, currentPly, currentSan, maiaRating, opponentRating]);

  return <div>
    {showPageHeader && <PageHeader
      eyebrow="Play"
      title="Replay a position"
      description="Return to a moment from one of your games, play another line, and notice what the position has to teach you."
      className="mb-5"
    />}
    {error && <p role="status" className="mb-4 text-sm text-amber-200">{error}. Available lines are shown below.</p>}
    {invalidPly !== null && <p role="status" className="mb-3 text-xs text-amber-200">The saved move list is invalid at ply {invalidPly + 1}; replay stops before that move.</p>}
    <div className="mx-auto w-full max-w-6xl">
      <div className="mb-4 flex justify-end">
        <div role="group" aria-label="Replay layout" className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1">
          <button type="button" aria-pressed={layoutMode === "centered"} onClick={() => setLayoutMode("centered")} className={`rounded-full px-3 py-1.5 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 ${layoutMode === "centered" ? "bg-white/10 text-white" : "text-neutral-500 hover:text-neutral-200"}`}>Centered board</button>
          <button type="button" aria-pressed={layoutMode === "right"} onClick={() => setLayoutMode("right")} className={`rounded-full px-3 py-1.5 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 ${layoutMode === "right" ? "bg-white/10 text-white" : "text-neutral-500 hover:text-neutral-200"}`}>Board right</button>
        </div>
      </div>
      {layoutMode === "centered" ? <>
        <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,600px)_minmax(0,1fr)] lg:gap-6">
          <div className="order-1 mx-auto w-full max-w-[600px] lg:order-none lg:col-start-2" style={{ width: "min(600px, 70vh, 100%)" }}>
            <MoveNavigation className="mb-3" currentPly={currentPly} totalPlies={moment.moves.length} movingColor={movingColor} onNavigate={navigateToPly} />
            <ChessgroundBoard fen={currentFen} orientation={moment.playerColor} maxSize={600}
              ghostLayers={lines && !isGameFinished ? [
                ...(lines[1]?.fen ? [{ fen: lines[1].fen, tint: "#60a5fa", label: "Stockfish" }] : []),
                ...(lines[2]?.fen && lines[2].fen !== lines[1]?.fen ? [{ fen: lines[2].fen, tint: "#f472b6", label: "Maia" }] : []),
              ] : undefined}
              ghostArrows={lines && !isGameFinished ? [
                ...(lines[1]?.from && lines[1]?.to ? [{ from: lines[1].from, to: lines[1].to, tint: "#60a5fa", label: "Stockfish" }] : []),
                ...(lines[2]?.from && lines[2]?.to ? [{ from: lines[2].from, to: lines[2].to, tint: "#f472b6", label: "Maia" }] : []),
              ] : undefined} />
          </div>
          <div className="order-2 lg:order-none lg:col-start-1 lg:row-start-1">
            {lines && !isGameFinished ? <PredictionPanel label="Stockfish ? engine pick" san={lines[1]?.san ?? null} evaluation={lines[1]?.playerEval ?? null} tone="sky" /> : <Card variant="muted" className="min-h-[180px] p-4"><p role="status" className="text-sm text-neutral-400">{isGameFinished ? "Game finished" : "Loading Stockfish?"}</p></Card>}
          </div>
          <div className="order-3 lg:order-none lg:col-start-3 lg:row-start-1">
            {lines && !isGameFinished ? <PredictionPanel label={`Typical ${maiaRating ?? "unknown"}-rated player`} san={lines[2]?.san ?? null} evaluation={lines[2]?.playerEval ?? null} tone="amber" /> : <Card variant="muted" className="min-h-[180px] p-4"><p role="status" className="text-sm text-neutral-400">{isGameFinished ? "No next move to predict" : "Loading Maia?"}</p></Card>}
          </div>
        </div>
        {isGameFinished && <p role="status" className="mt-3 text-center text-sm text-neutral-400">There are no next moves to predict from this position.</p>}
        {lines && !isGameFinished && <div className="mt-4 flex flex-col items-center gap-3 border-t border-white/10 pt-3">
          <MoveGuide currentSan={currentSan} predictionsAgree={predictionsAgree} />
          <div className="flex flex-wrap justify-center gap-2">
            {currentPly === moment.ply && <Button type="button" onClick={() => setAutopsyOpen(true)}>Position notes</Button>}
            <Button type="button" onClick={() => setCompareOpen(true)}>Compare boards</Button>
            {startHref && <Button href={startHref} variant="primary">Start this spar</Button>}
          </div>
        </div>}
      </> : <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,600px)] lg:gap-6">
        <aside aria-label="Position analysis" className="order-2 space-y-4 lg:order-none lg:col-start-1 lg:row-start-1">
          {lines && !isGameFinished ? <>
            <PredictionPanel label="Stockfish ? engine pick" san={lines[1]?.san ?? null} evaluation={lines[1]?.playerEval ?? null} tone="sky" />
            <PredictionPanel label={`Typical ${maiaRating ?? "unknown"}-rated player`} san={lines[2]?.san ?? null} evaluation={lines[2]?.playerEval ?? null} tone="amber" />
            <MoveGuide currentSan={currentSan} predictionsAgree={predictionsAgree} />
            <div className="flex flex-wrap gap-2">
              {currentPly === moment.ply && <Button type="button" onClick={() => setAutopsyOpen(true)}>Position notes</Button>}
              <Button type="button" onClick={() => setCompareOpen(true)}>Compare boards</Button>
              {startHref && <Button href={startHref} variant="primary">Start this spar</Button>}
            </div>
          </> : <Card variant="muted" className="p-4"><p role="status" className="text-sm leading-6 text-neutral-300">{isGameFinished ? "Game finished. There are no next moves to predict from this position." : "Loading Stockfish and Maia choices?"}</p></Card>}
        </aside>
        <div className="order-1 mx-auto w-full max-w-[600px] lg:order-none lg:col-start-2 lg:row-start-1" style={{ width: "min(600px, 70vh, 100%)" }}>
          <MoveNavigation className="mb-3" currentPly={currentPly} totalPlies={moment.moves.length} movingColor={movingColor} onNavigate={navigateToPly} />
          <ChessgroundBoard fen={currentFen} orientation={moment.playerColor} maxSize={600}
            ghostLayers={lines && !isGameFinished ? [
              ...(lines[1]?.fen ? [{ fen: lines[1].fen, tint: "#60a5fa", label: "Stockfish" }] : []),
              ...(lines[2]?.fen && lines[2].fen !== lines[1]?.fen ? [{ fen: lines[2].fen, tint: "#f472b6", label: "Maia" }] : []),
            ] : undefined}
            ghostArrows={lines && !isGameFinished ? [
              ...(lines[1]?.from && lines[1]?.to ? [{ from: lines[1].from, to: lines[1].to, tint: "#60a5fa", label: "Stockfish" }] : []),
              ...(lines[2]?.from && lines[2]?.to ? [{ from: lines[2].from, to: lines[2].to, tint: "#f472b6", label: "Maia" }] : []),
            ] : undefined} />
        </div>
      </div>}
    </div>
    {autopsyOpen && typeof document !== "undefined" && createPortal(
      <div className="ghost-share-overlay fixed inset-0 z-[1200] overflow-y-auto bg-black/85 p-4 sm:p-8" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAutopsyOpen(false); }}>
        <Card as="section" variant="muted" className="mx-auto my-4 max-w-3xl bg-[#10100f] p-5 text-white sm:p-8">
          <div className="mb-5 flex justify-end gap-2 ghost-share-controls">
            <Button type="button" onClick={() => window.print()} variant="primary">Print / save PDF</Button>
            <Button type="button" onClick={() => setAutopsyOpen(false)}>Close</Button>
          </div>
          <article className="ghost-autopsy-card grid gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(220px,0.8fr)] sm:items-center">
            <div>
              <p className="text-[10px] uppercase tracking-[0.28em] text-neutral-500">EightSquare · Position notes</p>
              <h2 className="mt-3 text-3xl font-semibold">A turning point in the game</h2>
              <p className="mt-2 text-sm text-neutral-400">Move {Math.floor(moment.ply / 2) + 1} · vs {moment.opponentUsername}</p>
              <div className="mt-6 border-t border-white/10 pt-4">
                <p className="text-xs text-neutral-500">Played move</p>
                <p className="mt-1 font-mono text-xl">{moment.playedSan}</p>
                <p className="mt-4 text-xs text-neutral-500">Saved evaluation loss</p>
                <p className="mt-1 text-2xl font-semibold text-amber-200">{moment.cpLoss === null
                  ? moment.mateAfter !== null && moment.mateAfter < 0
                    ? `Mate in ${Math.abs(moment.mateAfter)} against you`
                    : moment.mateBefore !== null && moment.mateBefore > 0
                      ? `Missed mate in ${moment.mateBefore}`
                      : "Mate evaluation changed"
                  : `${Math.round(moment.cpLoss)} cp`}</p>
                <p className="mt-4 text-xs text-sky-200">Stockfish: {lines?.[1]?.san ?? "Unavailable"}</p>
                <p className="mt-1 text-xs text-pink-200">Maia: {lines?.[2]?.san ?? "Unavailable"} <span className="text-neutral-500">(behavior prediction)</span></p>
              </div>
            </div>
            <div className="mx-auto w-full max-w-[340px]">
              <ChessgroundBoard fen={moment.fenBefore} orientation={moment.playerColor}
                ghostLayers={[
                  ...(lines?.[1]?.fen ? [{ fen: lines[1].fen, tint: "#60a5fa", label: "Stockfish" }] : []),
                  ...(lines?.[2]?.fen && lines[2].fen !== lines[1]?.fen ? [{ fen: lines[2].fen, tint: "#f472b6", label: "Maia" }] : []),
                ]}
                ghostArrows={[
                  ...(lines?.[1]?.from && lines[1]?.to ? [{ from: lines[1].from, to: lines[1].to, tint: "#60a5fa", label: "Stockfish" }] : []),
                  ...(lines?.[2]?.from && lines[2]?.to ? [{ from: lines[2].from, to: lines[2].to, tint: "#f472b6", label: "Maia" }] : []),
                ]} />
            </div>
          </article>
          <p className="mt-6 border-t border-white/10 pt-4 text-[10px] text-neutral-500">Stockfish shows the engine&apos;s pick; Maia shows what a typical player at that rating would play.</p>
        </Card>
      </div>,
      document.body,
    )}
    {compareOpen && typeof document !== "undefined" && createPortal(
      <div className="ghost-share-overlay fixed inset-0 z-[1000] overflow-y-auto bg-black/85 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCompareOpen(false); }}>
        <Card as="section" role="dialog" aria-modal="true" aria-labelledby="ghost-compare-title" variant="muted" className="mx-auto my-8 max-w-6xl bg-[#11110f] p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div><h2 id="ghost-compare-title" className="text-sm font-medium text-white">Sliding Doors · What happened vs. alternatives</h2><p className="mt-1 text-xs text-neutral-500">Same position, three futures — from your side of the board. Maia plays like a typical player at that rating, not your actual opponent.</p></div>
            <span className="flex gap-2 ghost-share-controls"><Button type="button" onClick={() => window.print()} variant="primary">Print / save PDF</Button><Button type="button" onClick={() => setCompareOpen(false)}>Close</Button></span>
          </div>
          <div className="mx-auto max-w-[480px]">
            <MoveNavigation className="mb-4" currentPly={currentPly} totalPlies={moment.moves.length} movingColor={movingColor} onNavigate={navigateToPly} />
          </div>
          {isGameFinished ? <>
            <div className="mx-auto max-w-[480px]"><ChessgroundBoard fen={currentFen} orientation={moment.playerColor} /></div>
            <p role="status" className="py-6 text-center text-sm text-neutral-400">Game finished. There are no next moves to predict from this position.</p>
          </> : !lines ? <p className="py-12 text-center text-sm text-neutral-400">Loading Stockfish and Maia choices…</p> : <>
          <div className="ghost-compare-start-board mx-auto mb-5 max-w-[480px]">
            <ChessgroundBoard fen={currentFen} orientation={moment.playerColor}
              ghostLayers={[
                ...(lines[1]?.fen ? [{ fen: lines[1].fen, tint: "#60a5fa", label: "Stockfish" }] : []),
                ...(lines[2]?.fen && lines[2].fen !== lines[1]?.fen ? [{ fen: lines[2].fen, tint: "#f472b6", label: "Maia" }] : []),
              ]}
              ghostArrows={[
                ...(lines[1]?.from && lines[1]?.to ? [{ from: lines[1].from, to: lines[1].to, tint: "#60a5fa", label: "Stockfish" }] : []),
                ...(lines[2]?.from && lines[2]?.to ? [{ from: lines[2].from, to: lines[2].to, tint: "#f472b6", label: "Maia" }] : []),
              ]} />
          </div>
          <div className="ghost-compare-lines grid gap-4 md:grid-cols-3">
            {lines.map((line, index) => <Card key={line.label} variant="muted" className={`p-3 ${index === 2 ? "ghost-compare-maia" : ""}`}>
              <p className="text-xs text-neutral-400">{line.label}</p>
              {line.fen ? <div className="mt-2"><ChessgroundBoard fen={line.fen} orientation={moment.playerColor} /></div> : <p className="mt-2 aspect-square content-center text-xs text-neutral-600">Unavailable</p>}
              <p className="mt-2 font-mono text-sm text-white">{line.san ?? "—"}</p>
              {line.detail && <p className="mt-1 text-xs text-neutral-400">{line.detail}</p>}
              {index === 2 && <p className="mt-1 text-[10px] text-pink-300/80">Maia&apos;s pick, not the engine&apos;s.</p>}
            </Card>)}
          </div>
          <SharedEvalBar lines={lines} />
          </>}
        </Card>
      </div>,
      document.body,
    )}

    <div className="mt-5 flex flex-wrap gap-3">
      <Button type="button" variant="primary" size="md" onClick={() => setShowSpar((shown) => !shown)} aria-expanded={showSpar}>
        {showSpar ? "Close spar" : "Drill this position"}
      </Button>
      <Button href={`/dashboard/games/${encodeURIComponent(moment.gameId)}?ply=${currentPly}`}>Replay full game from here</Button>
    </div>

    <section className="mt-7 border-t border-white/10 pt-5" aria-labelledby="ghost-progression-title">
      <div className="max-w-2xl">
        <p className="text-xs uppercase tracking-[0.22em] text-neutral-500">What happens next</p>
        <h2 id="ghost-progression-title" className="mt-2 text-lg font-medium text-neutral-100">Explore a short continuation</h2>
        <p className="mt-1 text-xs leading-5 text-neutral-500">See three moves ahead for both sides. Regenerate anytime to re-project from where you are.</p>
        {!isGameFinished && <p className="mt-2 font-mono text-[11px] text-neutral-400">Starting from ply {currentPly} · {movingColor} to move</p>}
      </div>
      {!isGameFinished && <Button type="button" variant="primary" className="mt-4" onClick={() => { continuationRequestedRef.current = true; void generateContinuation(!!visibleProgression); }} disabled={currentProgressionStage !== null} disabledCursor="wait">
        {currentProgressionStage ? "Working…" : visibleProgression ? "Regenerate Continuation" : "Generate Continuation"}
      </Button>}
      {isGameFinished && <p className="mt-4 text-xs text-neutral-400">Game finished. There are no next moves to continue from this position.</p>}
      {currentProgressionStage && <p className="mt-2 text-xs text-neutral-400" role="status" aria-live="polite">{currentProgressionStage}</p>}
      {currentProgressionError && <p className="mt-2 text-xs text-amber-200" role="alert">{currentProgressionError}</p>}
      {currentProgressionNotice && <p className="mt-2 text-xs text-neutral-500" role="status">{currentProgressionNotice}</p>}

      {visibleProgression && <div className="mt-5 space-y-3">
        {visibleProgression.lines.map((line) => <Button key={line.id} type="button" variant="secondary" size="md" onClick={() => setActiveProgressionLine(line)} disabled={line.moves.length === 0} className="!flex !h-auto !w-full !justify-start !whitespace-normal !text-left">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-neutral-100">{line.label}</span>
            {line.decisive && <Pill variant="primary">Decisive evaluation in line</Pill>}
          </span>
          <span className="mt-1 block text-xs leading-5 text-neutral-500">{line.description}</span>
          <span className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label={`${line.moves.length}-ply continuation timeline`}>
            {line.moves.map((move, index) => <span key={`${index}-${move.uci}`} className={`min-w-14 rounded-lg border px-2 py-1.5 text-center font-mono text-xs text-neutral-200 ${line.decisiveAtPly === index + 1 ? "border-amber-300/60 bg-amber-300/10" : "border-white/10 bg-white/[0.03]"}`} style={{ opacity: index < 2 ? 1 : index < 4 ? 0.8 : 0.5 }}>
              <span className="block text-[9px] text-neutral-500">{continuationPlyLabel(visibleProgression.startingFen, index, moment.playerColor)}</span>{move.san}
              {line.decisiveAtPly === index + 1 && <span className="mt-1 block text-[8px] uppercase tracking-wide text-amber-200">Decisive</span>}
            </span>)}
          </span>
          {line.decisiveAtPly === 0 && <span className="mt-2 block text-[11px] text-amber-200">{line.decisiveNote ?? "Position already decisive before this line."}</span>}
          {line.decisiveAtPly !== null && line.decisiveAtPly > 0 && line.decisiveNote && <span className="mt-2 block text-[11px] text-amber-200">{line.decisiveNote}</span>}
          {line.stopReason && <span className={`mt-2 block text-[11px] ${line.decisive ? "text-amber-200/80" : "text-neutral-500"}`}>{line.stopReason}</span>}
        </Button>)}
        <p className="text-[11px] text-neutral-500">Tiles fade as the line gets speculative — treat the tail as a vibe, not a forecast.</p>
        <p className="text-[10px] text-neutral-600">Saved in this browser only — won&apos;t follow you to another device.</p>
      </div>}
    </section>

    <NearMisses items={nearMisses} />

    {activeProgressionLine && visibleProgression && createPortal(
      <div className="fixed inset-0 z-[1100] overflow-y-auto bg-black/85 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveProgressionLine(null); }}>
        <Card as="section" role="dialog" aria-modal="true" aria-labelledby="progression-review-title" variant="muted" className="mx-auto my-5 max-w-6xl bg-[#11110f] p-4 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 id="progression-review-title" className="text-base font-medium text-white">{activeProgressionLine.label}</h2>
              <p className="mt-1 text-xs text-neutral-400">{activeProgressionLine.description}</p>
              {activeProgressionLine.id === "maia" && <p className="mt-1 text-[11px] text-pink-300/80">Maia&apos;s prediction — not what actually happened, and not a guarantee of how you&apos;d play.</p>}
            </div>
            <Button type="button" onClick={() => setActiveProgressionLine(null)}>Close</Button>
          </div>
          <GameReplay
            gameId={`${moment.gameId}-${currentPly}-continuation-${activeProgressionLine.id}`}
            moves={activeProgressionLine.moves.map((move) => move.san)}
            pgn={activeProgressionLine.pgn}
            flags={[]}
            evalPoints={[]}
            playerColor={movingColor}
            maiaRating={opponentRating}
            humanRating={maiaRating}
            opponentUsername={moment.opponentUsername}
            effectiveRatingFires={moment.effectiveRatingFires}
            initialFen={visibleProgression.startingFen}
            showSparControls={false}
          />
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            <p className="text-[11px] text-neutral-500">Both run locally in your browser. Stockfish evaluates; Maia predicts typical play at the shown rating.</p>
            <Button type="button" variant="primary" size="md" onClick={() => {
              const finalMove = activeProgressionLine.moves[activeProgressionLine.moves.length - 1];
              setSparFromProgressionFen(finalMove?.fen ?? visibleProgression.startingFen);
              setActiveProgressionLine(null);
            }}>Spar from this position</Button>
          </div>
        </Card>
      </div>,
      document.body,
    )}
    {sparFromProgressionFen && <div className="mt-5"><PositionSpar key={sparFromProgressionFen} fen={sparFromProgressionFen} humanColor={moment.playerColor} maiaRating={moment.opponentRating} humanRating={moment.playerRating} opponentUsername={moment.opponentUsername} effectiveRatingFires={moment.effectiveRatingFires} resolution={null} showPreviewBoard={false} autoStart /></div>}
    {showSpar && <div className="mt-5 max-w-[420px]"><PositionSpar fen={currentFen} humanColor={moment.playerColor} maiaRating={moment.opponentRating} humanRating={moment.playerRating} opponentUsername={moment.opponentUsername} effectiveRatingFires={moment.effectiveRatingFires} resolution={currentPly === moment.ply ? { gameId: moment.gameId, ply: moment.ply } : null} showPreviewBoard={false} /></div>}
  </div>;
}

function SharedEvalBar({ lines }: { lines: ReplayLine[] }) {
  const markers = [
    { label: "You", line: lines[0], color: "#f87171" },
    { label: "Typical player", line: lines[2], color: "#fbbf24" },
    { label: "Stockfish", line: lines[1], color: "#4ade80" },
  ];
  const position = (score: PlayerPerspectiveEval | null) => {
    if (!score) return null;
    const cp = score.cp ?? (score.mate === null ? null : score.mate > 0 ? 1000 : -1000);
    return cp === null ? null : Math.max(0, Math.min(100, (Math.max(-1000, Math.min(1000, cp)) + 1000) / 2000 * 100));
  };
  return <Card className="mt-5" aria-label="Resulting position evaluation comparison">
    <div className="flex items-center justify-between gap-3 text-[10px] uppercase tracking-widest text-neutral-500"><span>Worse for you</span><span>Shared evaluation · from your side</span><span>Better for you</span></div>
    <div className="relative mt-4 h-8">
      <div className="absolute inset-x-0 top-3 h-2 rounded-full" style={{ background: "linear-gradient(90deg, #7f1d1d 0%, #292524 50%, #166534 100%)" }} />
      <div className="absolute bottom-0 left-1/2 top-1 w-px bg-white/25" />
      {markers.map(({ label, line, color }) => {
        const left = position(line?.playerEval ?? null);
        return left === null ? null : <span key={label} className="absolute top-0 z-10 h-8 w-0.5" style={{ left: `${left}%`, backgroundColor: color }} title={`${label}: ${formatPlayerEval(line?.playerEval ?? null)}`} />;
      })}
    </div>
    <div className="mt-2 grid grid-cols-3 gap-2 text-[10px]">
      {markers.map(({ label, line, color }) => <p key={label} className="truncate" style={{ color }}>{label}: {formatPlayerEval(line?.playerEval ?? null)}</p>)}
    </div>
  </Card>;
}
