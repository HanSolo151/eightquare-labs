"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import type { Key } from "chessground/types";
import PositionSpar from "./PositionSpar";
import ChessgroundBoard from "./ChessgroundBoard";
import ComparePanel from "./ComparePanel";
import GameQualityBar from "./GameQualityBar";
import LiveGameContext from "./LiveGameContext";
import { useMaiaWorker } from "@/lib/maia/useMaiaWorker";
import { rerankMoves } from "@/lib/maia/rerank";
import { positionEvalAtPly, evalToDisplayCp, wdlFromCp, wdlFromMaiaValue, type Wdl } from "@/lib/eval/wdl";
import type { EvalPoint } from "@/types";
import Button from "@/components/ui/Button";
import Toggle from "@/components/ui/Toggle";
import Card from "@/components/ui/Card";

interface ReplayFlag {
  ply: number;
  san: string;
  severity: string;
  flagType: string;
  cpLoss: number | null;
  mateBefore: number | null;
  mateAfter: number | null;
  evalConfidence: "full" | "mate_only" | "degraded" | "degraded_mate_only";
  explanation: string;
  timeSpentSec: number;
  phaseAvgSec: number;
  timeRatio: number;
  gamePhase: string;
  patternDescription: string | null;
  findability?: { rank: number | null; probability: number; model?: string } | null;
}

export default function GameReplay({
  gameId,
  moves,
  flags,
  evalPoints,
  playerColor,
  maiaRating,
  humanRating,
  opponentUsername,
  effectiveRatingFires,
  initialPly = 0,
  autoStartSpar = false,
  initialFen,
  pgn,
  showSparControls = true,
  persistSparResolution = true,
}: {
  gameId: string;
  moves: string[];
  flags: ReplayFlag[];
  evalPoints: EvalPoint[];
  playerColor: "white" | "black";
  maiaRating: number | null;
  humanRating: number | null;
  opponentUsername: string;
  effectiveRatingFires: boolean;
  initialPly?: number;
  autoStartSpar?: boolean;
  initialFen?: string;
  pgn?: string;
  showSparControls?: boolean;
  persistSparResolution?: boolean;
}) {
  const replayMoves = useMemo(() => {
    if (!pgn) return moves;
    try {
      const chess = new Chess(initialFen);
      chess.loadPgn(pgn);
      return chess.history();
    } catch {
      return moves;
    }
  }, [initialFen, moves, pgn]);
  const [ply, setPly] = useState(() => Math.max(0, Math.min(replayMoves.length, initialPly)));
  const [activeMode, setActiveMode] = useState<"review" | "compare" | "spar">(autoStartSpar ? "spar" : "review");
  const [flagFilter, setFlagFilter] = useState<FlagFilter>("all");
  const { infer } = useMaiaWorker(true);
  const [findabilityByPly, setFindabilityByPly] = useState<Map<number, { rank: number | null; probability: number }>>(new Map());
  const moveListRef = useRef<HTMLOListElement>(null);
  const highFlagRef = useRef<HTMLElement>(null);
  const highPulsesSeen = useRef(new Set<string>());
  const { fen, invalidPly } = useMemo(() => {
    const chess = new Chess(initialFen);
    let invalid: number | null = null;
    for (let index = 0; index < ply; index++) {
      try {
        chess.move(replayMoves[index]);
      } catch {
        invalid = index;
        break;
      }
    }
    return { fen: chess.fen(), invalidPly: invalid };
  }, [initialFen, replayMoves, ply]);
  const visibleFlags = useMemo(() => flags.filter((flag) => {
    if (flagFilter === "all") return true;
    return flagFilter === "time" ? isTimePressureFlag(flag) : !isTimePressureFlag(flag);
  }), [flags, flagFilter]);
  const timeFlagCount = useMemo(() => flags.filter(isTimePressureFlag).length, [flags]);
  const flagsByPly = useMemo(() => new Map(visibleFlags.map((flag) => [flag.ply, flag])), [visibleFlags]);
  const bestMoveSanByPly = useMemo(() => {
    const uciByPly = new Map(evalPoints.map((point) => [point.ply, point.bestMoveUci]));
    const result = new Map<number, string>();
    for (const flag of visibleFlags) {
      const san = sanForUciAtPly(replayMoves, flag.ply, uciByPly.get(flag.ply) ?? null);
      if (san) result.set(flag.ply, san);
    }
    return result;
  }, [evalPoints, visibleFlags, replayMoves]);
  // A selected flag is a decision point: show the position before its move
  // so spar and its resolution marker refer to the same position.
  const currentFlag = flagsByPly.get(ply);
  const currentFlagBestMove = currentFlag ? bestMoveSanByPly.get(currentFlag.ply) ?? null : null;
  const flaggedPlies = useMemo(() => [...new Set(visibleFlags.map((flag) => flag.ply))].sort((a, b) => a - b), [visibleFlags]);
  const scrollFlagPly = currentFlag?.ply ?? flaggedPlies[0];
  const currentFindability = currentFlag
    ? currentFlag.findability ?? findabilityByPly.get(currentFlag.ply) ?? null
    : null;

  // Rating-level findability: for each flagged decision, ask what a Maia model
  // at the players' ratings ranks the engine's best move. This is the "would
  // someone at your level find this" check — display context, never a gate.
  useEffect(() => {
    const targets = visibleFlags.filter((flag) => flag.flagType === "decision_error" && !flag.findability).slice(0, 10);
    const uciByPly = new Map(evalPoints.map((point) => [point.ply, point.bestMoveUci]));
    const wanted = targets.filter((flag) => uciByPly.get(flag.ply));
    let active = true;
    const wantedPlies = new Set(wanted.map((flag) => flag.ply));
    const maxPly = Math.max(...wantedPlies);
    const fenByPly = new Map<number, string>();
    const chess = new Chess(initialFen);
    for (let index = 0; index <= maxPly && index <= replayMoves.length; index++) {
      if (wantedPlies.has(index)) fenByPly.set(index, chess.fen());
      if (index < replayMoves.length) {
        try { chess.move(replayMoves[index]); } catch { break; }
      }
    }
    const neutralOpponent = {
      username: "", gamesAnalyzed: 0, mostCommonOpenings: [], queenTradeRate: 0.5,
      aggressionIndex: 0.5, avgRating: null, fetchedAt: 0,
    };
    void (async () => {
      const results = new Map<number, { rank: number | null; probability: number }>();
      for (const flag of wanted) {
        const fenBefore = fenByPly.get(flag.ply);
        const bestUci = uciByPly.get(flag.ply);
        if (!fenBefore || !bestUci) continue;
        try {
          const inference = await infer(fenBefore, humanRating, maiaRating);
          const reranked = await rerankMoves({ fen: fenBefore, logitsMaia: inference.logitsMaia, opponentFeatures: neutralOpponent });
          const index = reranked.moves.findIndex((move) => move.uci === bestUci);
          if (index >= 0) results.set(flag.ply, { rank: index + 1, probability: reranked.moves[index].adjustedProbability });
        } catch {
          // Maia unavailable for this position — the flag simply shows no badge.
        }
        if (!active) return;
      }
      if (active) setFindabilityByPly(results);
    })();
    return () => { active = false; };
  }, [evalPoints, humanRating, infer, initialFen, maiaRating, replayMoves, visibleFlags]);

  // Maia value head for the eval bar: one inference per settled position.
  // Debounced so scrubbing the move list doesn't queue an inference per ply.
  const [maiaEval, setMaiaEval] = useState<{ fen: string; value: number | null; pending: boolean }>({ fen: "", value: null, pending: false });
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      infer(fen, humanRating, maiaRating)
        .then((result) => {
          if (active) setMaiaEval({ fen, value: result.logitsValue, pending: false });
        })
        .catch(() => {
          if (active) setMaiaEval({ fen, value: null, pending: false });
        });
    }, 150);
    return () => { active = false; clearTimeout(timer); };
  }, [fen, humanRating, infer, maiaRating]);
  const maiaView = {
    value: maiaEval.fen === fen ? maiaEval.value : null,
    sideWhite: fen.split(" ")[1] === "w",
    pending: maiaEval.fen !== fen || maiaEval.pending,
  };

  useEffect(() => {
    if (scrollFlagPly === undefined || !moveListRef.current) return;
    const list = moveListRef.current;
    const row = list.querySelector<HTMLElement>(`[data-flag-ply="${scrollFlagPly}"]`);
    if (!row) return;
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const targetTop = list.scrollTop + rowRect.top - listRect.top - list.clientHeight * 0.3;
    list.scrollTo({ top: Math.max(0, Math.min(targetTop, list.scrollHeight - list.clientHeight)), behavior: "smooth" });
  }, [scrollFlagPly]);

  function jumpToFirstFlag() {
    if (flaggedPlies.length > 0) setPly(flaggedPlies[0]);
  }

  function jumpToAdjacentFlag(direction: -1 | 1) {
    const currentFlagIndex = flaggedPlies.indexOf(ply);
    if (currentFlagIndex !== -1) {
      const target = flaggedPlies[currentFlagIndex + direction];
      if (target !== undefined) setPly(target);
      return;
    }
    const target = direction === 1
      ? flaggedPlies.find((flagPly) => flagPly >= ply)
      : [...flaggedPlies].reverse().find((flagPly) => flagPly < ply);
    if (target !== undefined) setPly(target);
  }

  const currentFlagIndex = flaggedPlies.indexOf(ply);
  const canGoToPreviousFlag = currentFlagIndex > 0 || (currentFlagIndex === -1 && flaggedPlies.some((flagPly) => flagPly < ply));
  const canGoToNextFlag = (currentFlagIndex >= 0 && currentFlagIndex < flaggedPlies.length - 1) || (currentFlagIndex === -1 && flaggedPlies.some((flagPly) => flagPly >= ply));
  const lastMoveAtPly = lastMove(replayMoves, ply, initialFen);

  useEffect(() => {
    if (currentFlag?.severity !== "high" || !highFlagRef.current) return;
    const positionKey = `${gameId}:${currentFlag.ply}`;
    if (highPulsesSeen.current.has(positionKey)) return;
    highPulsesSeen.current.add(positionKey);
    const pulse = highFlagRef.current.animate(
      [
        { boxShadow: "0 0 0 0 rgba(251,113,133,0)" },
        { boxShadow: "0 0 18px 2px rgba(251,113,133,0.28)" },
        { boxShadow: "0 0 0 0 rgba(251,113,133,0)" },
      ],
      { duration: 900, iterations: 1 },
    );
    return () => pulse.cancel();
  }, [gameId, currentFlag?.ply, currentFlag?.severity]);

  return (
    <div className="grid gap-5 lg:h-[calc(100vh-12rem)] lg:min-h-[600px] lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.9fr)] lg:overflow-hidden">
      <section className="flex min-h-0 flex-col gap-4">
        {activeMode === "review" && <>
          <div className="mx-auto w-full max-w-[560px] rounded-xl border border-line bg-card p-2">
            <ChessgroundBoard fen={fen} orientation={playerColor} lastMove={lastMoveAtPly} />
          </div>
          <Card as="nav" aria-label="Game move navigation" className="mx-auto flex w-full max-w-[560px] items-center justify-between px-3 py-2">
          <Button type="button" variant="ghost" onClick={() => setPly(0)} disabled={ply === 0} aria-label="Go to start">|‹</Button>
          <Button type="button" variant="ghost" onClick={() => setPly((value) => Math.max(0, value - 1))} disabled={ply === 0} aria-label="Previous move">←</Button>
          <span className="font-mono text-xs tabular-nums text-mute">{ply} / {replayMoves.length} ply</span>
          <Button type="button" variant="ghost" onClick={() => setPly((value) => Math.min(replayMoves.length, value + 1))} disabled={ply >= replayMoves.length} aria-label="Next move">→</Button>
          <Button type="button" variant="ghost" onClick={() => setPly(replayMoves.length)} disabled={ply >= replayMoves.length} aria-label="Go to end">›|</Button>
          </Card>
          {invalidPly !== null && <p role="status" className="text-xs text-gold-ink">The saved move list is invalid at ply {invalidPly + 1}; replay stops before that move.</p>}
        </>}
        {activeMode === "compare" && <ComparePanel
          key={`${gameId}:${ply}`}
          fen={fen}
          playedSan={replayMoves[ply] ?? null}
          playerColor={playerColor}
          maiaRating={maiaRating}
          humanRating={humanRating}
          cpLoss={currentFlag?.cpLoss ?? null}
        />}
        {activeMode === "spar" && <PositionSpar
          key={`${gameId}:${currentFlag?.ply ?? ply}:spar`}
          fen={fen}
          humanColor={playerColor}
          maiaRating={maiaRating}
          humanRating={humanRating}
          opponentUsername={opponentUsername}
          effectiveRatingFires={effectiveRatingFires}
          resolution={persistSparResolution && currentFlag ? { gameId, ply: currentFlag.ply } : null}
          autoStart
          prewarmMaia={showSparControls}
          prewarmMimic={showSparControls}
          showControls={showSparControls}
          inlineSpar
          onOpenChange={(open) => { if (!open) setActiveMode("review"); }}
          viewLastMove={lastMoveAtPly}
        />}
      </section>

      <div className="min-h-0 space-y-4 lg:overflow-y-auto lg:pr-2">
        <nav className="sticky top-0 z-20 rounded-2xl bg-paper/95 backdrop-blur" aria-label="Review mode">
          <Toggle value={activeMode} options={[{ value: "review", label: "Review" }, { value: "compare", label: "Compare" }, { value: "spar", label: "Spar" }]} onChange={setActiveMode} ariaLabel="Game review mode" className="w-full justify-between" />
        </nav>
        <EvalBar evalPoints={evalPoints} ply={ply} maia={maiaView} />
        {activeMode === "review" && <EvalTimeline moves={replayMoves} flags={visibleFlags} evalPoints={evalPoints} selectedPly={ply} onJump={setPly} />}
        {activeMode === "review" && <GameQualityBar moves={replayMoves} evalPoints={evalPoints} playerColor={playerColor} selectedPly={ply} onJump={setPly} />}
        {(activeMode === "review" || activeMode === "spar") && <Card variant="muted">
          <div className="flex items-center justify-between gap-3">
            <div><p className="text-xs uppercase tracking-widest text-mute">Move list</p><p className="mt-1 text-xs text-mute">{activeMode === "spar" ? "Select a move to restart Spar from before that move." : "Flagged moves open before the decision so you can play that position."}</p></div>
            <div className="flex items-center gap-1.5">
              <Button type="button" variant="ghost" onClick={() => jumpToAdjacentFlag(-1)} disabled={!canGoToPreviousFlag} aria-label="Previous flagged position" title="Previous flagged position">←</Button>
              <Button type="button" variant="ghost" onClick={jumpToFirstFlag} disabled={flaggedPlies.length === 0}>{visibleFlags.length} positions to explore</Button>
              <Button type="button" variant="ghost" onClick={() => jumpToAdjacentFlag(1)} disabled={!canGoToNextFlag} aria-label="Next flagged position" title="Next flagged position">→</Button>
            </div>
          </div>
          {replayMoves.length === 0 ? <p className="mt-5 text-sm text-mute">No saved moves for this game.</p> : <ol ref={moveListRef} className="mt-4 grid max-h-[420px] grid-cols-2 content-start gap-1 overflow-y-auto sm:grid-cols-3">
            {replayMoves.map((san, index) => {
              const flag = flagsByPly.get(index);
              const active = activeMode === "spar" ? ply === index : flag ? ply === index : ply === index + 1;
              const isWhite = index % 2 === 0;
              const targetPly = activeMode === "spar" || flag ? index : index + 1;
              return <li key={`${index}-${san}`} data-flag-ply={flag ? index : undefined} className={`flex min-w-0 items-center rounded-lg px-1 ${active ? "bg-pos/15" : "hover:bg-panel"}`}>
                {isWhite && <span className="shrink-0 pr-1 text-[10px] text-mute">{Math.floor(index / 2) + 1}.</span>}
                <Button type="button" variant={active ? "primary" : "ghost"} onClick={() => setPly(targetPly)} className="!min-w-0 !flex-1 !justify-start !truncate !text-left !text-xs" aria-current={active ? "step" : undefined} title={activeMode === "spar" || flag ? `Start from before move ${Math.floor(index / 2) + 1}${isWhite ? ". White" : "... Black"} ${san}` : `Go to ${Math.floor(index / 2) + 1}${isWhite ? ". White" : "... Black"} ${san}`}>
                  {san}{flag && <span className={`ml-1.5 inline-block size-1.5 rounded-full align-middle ${severityDot(flag.severity)}`} aria-label={`${flag.severity} flag`} title={`${flag.severity} flag`} />}
                </Button>
              </li>;
            })}
          </ol>}
        </Card>}

        {flags.length > 0 && <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Flag filter">
          {([
            ["all", `All ${flags.length}`],
            ["positional", `Positional ${flags.length - timeFlagCount}`],
            ["time", `Time pressure ${timeFlagCount}`],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={flagFilter === id} onClick={() => setFlagFilter(id)}
              className={`rounded-full border px-3 py-1 text-[11px] transition-colors ${flagFilter === id ? "border-line-strong bg-panel text-ink" : "border-transparent text-mute hover:border-line hover:text-ink"}`}>
              {label}
            </button>
          ))}
        </div>}
        {currentFlag ? <Card className={`${currentFlag.severity === "high" ? "border-neg/20 bg-neg/[0.04]" : currentFlag.severity === "medium" ? "border-gold/15 bg-gold/[0.04]" : "border-info/15 bg-info/[0.03]"}`}>
          <section ref={highFlagRef}>
          <p className={`text-[10px] uppercase tracking-widest ${currentFlag.severity === "high" ? "text-neg/80" : currentFlag.severity === "medium" ? "text-gold-ink/70" : "text-info/70"}`}>{currentFlag.severity === "high" ? "A key turning point" : currentFlag.severity === "medium" ? "Worth a closer look" : "An interesting position"}</p>
          <h2 className="mt-2 text-lg font-semibold">Move {Math.floor(currentFlag.ply / 2) + 1}: {currentFlag.san}</h2>
          <p className={`mt-1 text-xs capitalize ${currentFlag.severity === "high" ? "text-neg" : currentFlag.severity === "medium" ? "text-gold-ink" : "text-info"}`}>{currentFlag.cpLoss === null ? "Engine line: forced mate" : `Engine evaluation changed by ${(currentFlag.cpLoss / 100).toFixed(1)} pawns`}{currentFlag.evalConfidence === "degraded" || currentFlag.evalConfidence === "degraded_mate_only" ? " · lower-depth estimate; explore with care" : ""}</p>
          <p className="mt-2 text-xs leading-5 text-mute">{currentFlag.explanation}</p>
          {currentFlagBestMove && <p className="mt-2 text-xs leading-5 text-ink/70">A stronger try here: <span className="font-mono text-ink">{currentFlagBestMove}</span></p>}
          {isTimePressureFlag(currentFlag) && <p className="mt-2 text-xs leading-5 text-gold-ink/90">Played in {currentFlag.timeSpentSec.toFixed(0)}s — about {currentFlag.timeRatio.toFixed(2)}× your usual {currentFlag.phaseAvgSec > 0 ? `~${currentFlag.phaseAvgSec.toFixed(0)}s` : "think time"} in this phase. Worth a second look at what else was there.</p>}
          {currentFindability && <p className="mt-2 text-xs leading-5 text-mute">
            {currentFindability.rank === 1
              ? "Maia's own pick here — clearly within reach at your level."
              : currentFindability.rank !== null && currentFindability.rank <= 3
                ? `Maia ranks it #${currentFindability.rank} at your level — findable, but not the automatic try.`
                : `Maia ranks it #${currentFindability.rank ?? "deep"} — a deep engine resource, hard to expect at your level.`}
            <span className="text-mute"> {(currentFindability.probability * 100).toFixed(0)}% model weight</span>
          </p>}
          {currentFlag.timeSpentSec > 0 && currentFlag.phaseAvgSec > 0 && <LiveGameContext phase={currentFlag.gamePhase} timeSpentSec={currentFlag.timeSpentSec} phaseAvgSec={currentFlag.phaseAvgSec} opponentUsername={opponentUsername} />}
          {currentFlag.patternDescription && <p className="mt-2 text-xs leading-5 text-ink/70">This matches a recurring weakness: <strong>{currentFlag.patternDescription}</strong>.</p>}
          {activeMode === "review" && <Button type="button" variant="primary" size="md" onClick={() => setActiveMode("compare")} className="mt-4">Compare moves →</Button>}
          </section>
        </Card> : activeMode === "spar" ? <Card className="text-xs text-mute">Spar starts from the saved position at {ply} / {replayMoves.length} ply. Choose any move above to change the starting point.</Card> : <Card className="text-xs text-mute">{ply === 0 ? "Starting position" : "No stored flag for this move."}</Card>}
        {activeMode !== "spar" && <p className="text-[10px] leading-5 text-mute">Built from your saved game and analysis — nothing fetched from Lichess.</p>}
      </div>
    </div>
  );
}

function EvalTimeline({ moves, flags, evalPoints, selectedPly, onJump }: {
  moves: string[];
  flags: ReplayFlag[];
  evalPoints: EvalPoint[];
  selectedPly: number;
  onJump: (ply: number) => void;
}) {
  const plotted = evalPoints.flatMap((point) => {
    if (point.ply < 0 || point.ply >= moves.length || point.cpAfter === null) return [];
    const moverSign = point.ply % 2 === 0 ? 1 : -1;
    const whiteCp = point.cpAfter * moverSign;
    const x = moves.length <= 1 ? 0 : point.ply / (moves.length - 1) * 1000;
    const y = 50 - Math.max(-600, Math.min(600, whiteCp)) / 600 * 38;
    return [{ ply: point.ply, x, y }];
  });
  const points = plotted.map(({ x, y }) => `${x},${y}`).join(" ");
  const severityRank: Record<string, number> = { low: 0, medium: 1, high: 2 };
  const flagsByPly = new Map<number, ReplayFlag>();
  for (const flag of flags) {
    const previous = flagsByPly.get(flag.ply);
    if (!previous || (severityRank[flag.severity] ?? 0) > (severityRank[previous.severity] ?? 0)) {
      flagsByPly.set(flag.ply, flag);
    }
  }
  const uniqueFlags = [...flagsByPly.values()].sort((a, b) => a.ply - b.ply);

  return <Card aria-label="Game evaluation timeline" className="p-3">
    <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-widest text-mute">
      <span>White advantage</span><span>{evalPoints.length ? `${plotted.length} eval points` : "Evaluation unavailable"}</span>
    </div>
    <div className="relative h-14 overflow-hidden rounded-full border border-line bg-panel">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <line x1="0" y1="50" x2="1000" y2="50" stroke="rgba(255,255,255,.12)" strokeDasharray="4 8" />
        {points && <polyline points={points} fill="none" stroke="#d4d4d8" strokeWidth="3" vectorEffect="non-scaling-stroke" />}
      </svg>
      {uniqueFlags.map((flag) => <Button key={`${flag.ply}-${flag.flagType}`} type="button" variant="ghost" onClick={() => onJump(flag.ply)}
        aria-label={`Jump to move ${Math.floor(flag.ply / 2) + 1}, ${flag.san}, ${flag.severity} flag`}
        title={`Move ${Math.floor(flag.ply / 2) + 1} · ${flag.san} · ${flag.severity}`}
        className="!absolute !inset-y-0 !z-10 !h-auto !min-h-0 !w-1 !min-w-0 !-translate-x-1/2 !rounded-full !border-0 !p-0 !shadow-none"
        style={{ left: `${moves.length <= 1 ? 0 : flag.ply / (moves.length - 1) * 100}%`, width: selectedPly === flag.ply ? "0.375rem" : "0.25rem", backgroundColor: flag.severity === "high" ? "#fb7185" : flag.severity === "medium" ? "#fcd34d" : "#a3a3a3", opacity: selectedPly === flag.ply ? 1 : 0.8, boxShadow: selectedPly === flag.ply ? "0 0 8px rgba(251,191,36,.8)" : undefined }} />)}
      {selectedPly < moves.length && <span aria-hidden="true" className="absolute inset-y-0 z-[5] w-px bg-panel" style={{ left: `${moves.length <= 1 ? 0 : selectedPly / (moves.length - 1) * 100}%` }} />}
    </div>
    <div className="mt-1 flex justify-between text-[9px] text-mute"><span>Start</span><span>End</span></div>
  </Card>;
}

function EvalBar({ evalPoints, ply, maia }: {
  evalPoints: EvalPoint[];
  ply: number;
  maia: { value: number | null; sideWhite: boolean; pending: boolean };
}) {
  const point = evalPoints.find((entry) => entry.ply === ply);
  const engineEval = positionEvalAtPly(point, ply);
  const engineCp = evalToDisplayCp(engineEval);
  const engineWdl = engineCp === null ? null : wdlFromCp(engineCp);
  const maiaWdl = maia.value === null ? null : wdlFromMaiaValue(maia.value, maia.sideWhite);
  const engineLabel = engineEval.mateWhite !== null && engineEval.mateWhite !== 0
    ? `M${Math.abs(engineEval.mateWhite)} ${engineEval.mateWhite > 0 ? "White" : "Black"}`
    : engineCp === null ? "—" : `${engineCp >= 0 ? "White" : "Black"} +${(Math.abs(engineCp) / 100).toFixed(2)}`;
  return <Card aria-label="Evaluation probabilities" variant="muted" className="space-y-3 p-3">
    <EvalBarRow label="Engine" wdl={engineWdl} readout={engineLabel} />
    <EvalBarRow
      label="Maia"
      wdl={maiaWdl}
      readout={maia.pending ? "evaluating…" : maiaWdl === null ? "unavailable" : leaderLabel(maiaWdl)}
    />
  </Card>;
}

function EvalBarRow({ label, wdl, readout }: { label: string; wdl: Wdl | null; readout: string }) {
  return <div>
    <div className="flex items-baseline justify-between gap-2 text-[10px]">
      <span className="uppercase tracking-widest text-mute">{label}</span>
      <span className="tabular-nums text-ink/70">{readout}</span>
    </div>
    {wdl ? <>
      <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full border border-line" role="img"
        aria-label={`${label}: White ${(wdl.white * 100).toFixed(0)}%, draw ${(wdl.draw * 100).toFixed(0)}%, Black ${(wdl.black * 100).toFixed(0)}%`}>
        <span className="bg-zinc-200" style={{ width: `${wdl.white * 100}%` }} />
        <span className="bg-zinc-500" style={{ width: `${wdl.draw * 100}%` }} />
        <span className="bg-zinc-800" style={{ width: `${wdl.black * 100}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[9px] tabular-nums text-mute">
        <span>W {(wdl.white * 100).toFixed(0)}%</span>
        <span>D {(wdl.draw * 100).toFixed(0)}%</span>
        <span>B {(wdl.black * 100).toFixed(0)}%</span>
      </div>
    </> : <div className="mt-1.5 h-2.5 rounded-full bg-card" />}
  </div>;
}

function leaderLabel(wdl: Wdl): string {
  const entries: Array<[keyof Wdl, string]> = [["white", "White"], ["draw", "Draw"], ["black", "Black"]];
  const [key, name] = entries.reduce((best, entry) => (wdl[entry[0]] > wdl[best[0]] ? entry : best));
  return `${name} ${(wdl[key] * 100).toFixed(0)}%`;
}

function lastMove(moves: string[], ply: number, initialFen?: string): [Key, Key] | undefined {
  if (ply === 0) return undefined;
  const chess = new Chess(initialFen);
  try {
    for (let index = 0; index < ply; index++) chess.move(moves[index]);
    const history = chess.history({ verbose: true });
    const move = history[history.length - 1];
    return move ? [move.from, move.to] : undefined;
  } catch {
    return undefined;
  }
}

type FlagFilter = "all" | "positional" | "time";
const TIME_PRESSURE_RATIO = 0.5;

function isTimePressureFlag(flag: ReplayFlag): boolean {
  return Number.isFinite(flag.timeRatio) && flag.timeRatio < TIME_PRESSURE_RATIO;
}

function sanForUciAtPly(moves: string[], ply: number, uci: string | null): string | null {
  if (!uci || uci.length < 4) return null;
  const chess = new Chess();
  for (let index = 0; index < ply; index++) {
    try {
      if (!chess.move(moves[index])) return null;
    } catch {
      return null;
    }
  }
  try {
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
    return move ? move.san : null;
  } catch {
    return null;
  }
}

function severityDot(severity: string) {
  if (severity === "high") return "bg-neg";
  if (severity === "medium") return "bg-gold";
  return "bg-info";
}
