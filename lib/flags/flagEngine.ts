import type { MoveFeature, PlayerProfile, WeaknessProfile, GameEval, EvalPoint, FlaggedMove } from "@/types";
import { checkCausality, moverScore } from "./causality";
import { toPlayerPerspective } from "@/lib/eval/toPlayerPerspective";

// Used by opponent timing analytics; it is deliberately not a gate for
// flagging this account's own objective evaluation losses.
export const TIME_RATIO_COLLAPSE_THRESHOLD = 0.35;
export const MIN_CP_LOSS = 100;
export const MEDIUM_SEVERITY_MIN_CP_LOSS = 150;
export const FULL_CONFIDENCE_MIN_DEPTH = 16;

// Phase 2b: tilt cascade — a run of 2 to 4 consecutive own moves, each
// losing at least CASCADE_PER_MOVE_MIN_CP_LOSS, that together add up to a
// real decline (CASCADE_TOTAL_MIN_CP_LOSS). The per-move bar is
// deliberately lower than MIN_CP_LOSS above — an individual move in the
// run doesn't need to be an outright blunder on its own for the run as a
// whole to represent a tilt.
const CASCADE_MIN_LENGTH = 2;
const CASCADE_MAX_LENGTH = 4;
const CASCADE_PER_MOVE_MIN_CP_LOSS = 50;
const CASCADE_TOTAL_MIN_CP_LOSS = 250;

// A move played from an already-lost position did not lose the game — the
// game was lost earlier. Flagging it adds noise, not signal.
const LOST_POSITION_CP = -400;

// A move that leaves the player clearly winning did not change the outcome —
// "you were +5 and ended +4" is not a flag. Mate transitions are exempt:
// giving up a forced mate is flag-worthy even in a won position.
const STILL_WINNING_CP = 250;

// Tactical positions whipsaw: single-PV evals swing several pawns between
// consecutive plies, so a "loss" smaller than the position's own noise floor
// is indistinguishable from misevaluation.
const VOLATILITY_WINDOW_PLIES = 6;

function preMoveScore(evalPoint: EvalPoint): number | null {
  if (evalPoint.cpBefore !== null) return evalPoint.cpBefore;
  if (evalPoint.mateBefore !== null) return evalPoint.mateBefore > 0 ? 100_000 : -100_000;
  return null;
}

function isAlreadyLost(evalPoint: EvalPoint | undefined): boolean {
  if (!evalPoint) return false;
  const score = preMoveScore(evalPoint);
  return score !== null && score <= LOST_POSITION_CP;
}

export function flagMoves(
  moveFeatures: MoveFeature[],
  profile: PlayerProfile,
  weaknessProfile: WeaknessProfile,
  gameEval: GameEval,
  playerColor: "white" | "black",
  gameResult?: "win" | "loss" | "draw" | null
): FlaggedMove[] {
  // Phase-only buckets are not specific enough to justify recurring-pattern labels.
  void weaknessProfile;
  const individualFlags: FlaggedMove[] = [];
  const evalByPly = new Map(gameEval.points.map((p) => [p.ply, p]));

  // Player-perspective score after each ply — used for the outcome gate
  // (still winning?) and the volatility gate (is this drop bigger than the
  // position's own eval noise?).
  const playerScoreAfter = new Map<number, number>();
  for (const point of gameEval.points) {
    const score = moverScore(point.cpAfter, point.mateAfter);
    if (score !== null) playerScoreAfter.set(point.ply, toPlayerPerspective(score, point.ply, playerColor));
  }
  const sortedScores = [...playerScoreAfter.entries()].sort((a, b) => a[0] - b[0]);
  const swings = sortedScores.slice(1).map((entry, i) => ({
    ply: entry[0],
    delta: Math.abs(entry[1] - sortedScores[i][1]),
  }));
  // Swings at the player's own plies carry the signal being measured — the
  // noise floor is built from opponent moves only, whose eval swings reflect
  // the position's intrinsic tactical volatility.
  const ownPlies = new Set(
    gameEval.points
      .filter((p) => (p.ply % 2 === 0 ? "white" : "black") === playerColor)
      .map((p) => p.ply),
  );
  const localVolatility = (ply: number): number => {
    let max = 0;
    for (const swing of swings) {
      if (ownPlies.has(swing.ply)) continue;
      if (swing.ply >= ply - VOLATILITY_WINDOW_PLIES && swing.ply <= ply + VOLATILITY_WINDOW_PLIES) {
        max = Math.max(max, swing.delta);
      }
    }
    return max;
  };

  // Do not report "by the end of the game" conclusions from partial evals.
  const expectedPlyCount = moveFeatures.reduce((max, move) => Math.max(max, move.ply + 1), 0);
  if (gameEval.points.length !== expectedPlyCount || evalByPly.size !== expectedPlyCount ||
      Array.from({ length: expectedPlyCount }, (_, ply) => evalByPly.has(ply)).some((present) => !present)) {
    return [];
  }

  for (const move of [...moveFeatures].sort((a, b) => a.ply - b.ply)) {
    if (move.color !== playerColor) continue;
    const evalPoint = evalByPly.get(move.ply);
    if (!evalPoint) continue;
    const resolved = resolveCpLoss(evalPoint);
    if (!resolved) continue;
    const { cpLoss, evalConfidence, mateBefore, mateAfter, mateLoss } = resolved;
    if (cpLoss !== null && cpLoss < MIN_CP_LOSS) continue;
    if (cpLoss === null && !mateLoss) continue;
    // Borderline losses are too unstable at shallow search to present as findings.
    // Keep them eligible after the configured full-depth target is reached.
    if (cpLoss !== null && cpLoss < MEDIUM_SEVERITY_MIN_CP_LOSS &&
        (evalConfidence === "degraded" || evalConfidence === "degraded_mate_only")) continue;

    const causality = checkCausality(gameEval, move.ply, playerColor);
    if (!causality.heldToEnd) continue;
    if (isAlreadyLost(evalPoint)) continue;

    // Outcome gate: cp-loss flags require the position to have actually gotten
    // worse for the player — a drop that leaves them clearly winning changed
    // nothing. Mate transitions are exempt (cpLoss is null for those anyway).
    if (cpLoss !== null) {
      const afterScore = playerScoreAfter.get(move.ply);
      if (afterScore !== undefined && afterScore >= STILL_WINNING_CP) continue;
      // Won-game gate: in a game the player won, a "loss" that still left
      // them better (or level) never mattered — the result was never in
      // doubt. Only moves that actually turned the position against them
      // are worth flagging.
      if (gameResult === "win" && afterScore !== undefined && afterScore >= 0) continue;
      // Volatility gate: the drop must exceed the position's own eval noise —
      // in whipsawing tactical positions a sub-noise "loss" is misevaluation.
      if (cpLoss <= localVolatility(move.ply)) continue;
    }

    // Timing is descriptive context, never an eligibility gate or a claim
    // about the player's mental state. A flagged move stays flaggable when
    // clocks are absent, the profile is sparse, or the move was very fast.
    // The ratio is still recorded so the UI can mark rushed decisions.
    const phaseAvgSec = profile.avgMoveTimeSecByPhase?.[move.gamePhase] ?? null;
    const timeRatio = move.timeSpentSec !== null && phaseAvgSec !== null && phaseAvgSec > 0
      ? move.timeSpentSec / phaseAvgSec
      : 1;
    individualFlags.push(buildFlag(
      move, timeRatio, phaseAvgSec ?? 0, cpLoss, causality, "decision_error", null, evalConfidence, mateBefore, mateAfter,
    ));
  }

  const cascades = detectTiltCascades(moveFeatures, evalByPly, playerColor, gameEval, {
    scoreAfter: (ply) => playerScoreAfter.get(ply),
    volatility: (ply) => localVolatility(ply),
    gameResult,
  });
  // A cascade is a summary of the included individual losses, not an extra
  // duplicate event at its final ply.
  const cascadeRanges = cascades.map((flag) => flag.cascadeMeta!).filter(Boolean);
  const standalone = individualFlags.filter((flag) => !cascadeRanges.some((range) =>
    flag.ply >= range.startPly && flag.ply <= range.startPly + range.sequenceLength * 2 - 2
  ));
  return [...dedupeAdjacentMoves(standalone), ...cascades].sort((a, b) => (b.cpLoss ?? 0) - (a.cpLoss ?? 0));
}

/**
 * Two decision_error flags on consecutive own moves (2 plies apart) describe
 * one collapse, not two mistakes — keep only the larger loss.
 */
function dedupeAdjacentMoves(flags: FlaggedMove[]): FlaggedMove[] {
  const out: FlaggedMove[] = [];
  for (const flag of [...flags].sort((a, b) => a.ply - b.ply)) {
    const prev = out[out.length - 1];
    if (prev && flag.flagType === "decision_error" && prev.flagType === "decision_error" && flag.ply - prev.ply === 2) {
      if ((flag.cpLoss ?? 0) > (prev.cpLoss ?? 0)) out[out.length - 1] = flag;
      continue;
    }
    out.push(flag);
  }
  return out;
}

/**
 * Resolves real centipawn loss or preserves the raw mate scores separately.
 * Mate-backed evaluations never receive a fabricated centipawn magnitude.
 */
export function resolveCpLoss(evalPoint: EvalPoint): {
  cpLoss: number | null;
  mateBefore: number | null;
  mateAfter: number | null;
  mateLoss: boolean;
  evalConfidence: FlaggedMove["evalConfidence"];
} | null {
  if (!Number.isFinite(evalPoint.depth) || evalPoint.depth < 8) return null;
  if ((evalPoint.cpBefore !== null && evalPoint.mateBefore !== null) ||
      (evalPoint.cpAfter !== null && evalPoint.mateAfter !== null)) return null;
  const beforeHasScore = evalPoint.cpBefore !== null
    ? Number.isFinite(evalPoint.cpBefore)
    : evalPoint.mateBefore !== null && Number.isFinite(evalPoint.mateBefore);
  const afterHasScore = evalPoint.cpAfter !== null
    ? Number.isFinite(evalPoint.cpAfter)
    : evalPoint.mateAfter !== null && Number.isFinite(evalPoint.mateAfter);
  if (!beforeHasScore || !afterHasScore) return null;
  const hasMateScore = evalPoint.mateBefore !== null || evalPoint.mateAfter !== null;
  const isDegraded = evalPoint.depth < FULL_CONFIDENCE_MIN_DEPTH;
  return {
    cpLoss: hasMateScore ? null : evalPoint.cpBefore! - evalPoint.cpAfter!,
    mateBefore: evalPoint.mateBefore,
    mateAfter: evalPoint.mateAfter,
    mateLoss: hasMateScore && isMateLoss(evalPoint),
    evalConfidence: hasMateScore
      ? isDegraded ? "degraded_mate_only" : "mate_only"
      : isDegraded ? "degraded" : "full",
  };
}

function isMateLoss(point: EvalPoint): boolean {
  const { mateBefore, mateAfter, cpAfter } = point;
  if (mateAfter !== null && mateAfter < 0) return mateBefore === null || mateBefore > 0;
  return mateBefore !== null && mateBefore > 0 && mateAfter === null && cpAfter !== null;
}

/**
 * Phase 2b: scans the player's own moves in ply order for a run of 2–4
 * consecutive moves that each lose at least CASCADE_PER_MOVE_MIN_CP_LOSS,
 * where the run's total loss clears CASCADE_TOTAL_MIN_CP_LOSS. Greedy,
 * non-overlapping: once a run is found (or a potential run is rejected),
 * scanning continues from the next unconsumed move. A move can still also
 * be flagged individually as collapse/time_paradox/pattern_repeat by the
 * main loop above — tilt_cascade flags are additive, not exclusive of those
 * (a cascade and a single-move collapse flag describe different things and
 * deliberately aren't deduplicated against each other here).
 */
function detectTiltCascades(
  moveFeatures: MoveFeature[],
  evalByPly: Map<number, EvalPoint>,
  playerColor: "white" | "black",
  gameEval: GameEval,
  gates: {
    scoreAfter: (ply: number) => number | undefined;
    volatility: (ply: number) => number;
    gameResult?: "win" | "loss" | "draw" | null;
  }
): FlaggedMove[] {
  const ownMoves = moveFeatures
    .filter((m) => m.color === playerColor)
    .sort((a, b) => a.ply - b.ply);

  const flagged: FlaggedMove[] = [];
  let i = 0;

  while (i < ownMoves.length) {
    let runEnd = i;
    let totalLoss = 0;

    while (runEnd < ownMoves.length && runEnd - i < CASCADE_MAX_LENGTH) {
      const evalPoint = evalByPly.get(ownMoves[runEnd].ply);
      if (!evalPoint) break;
      const resolved = resolveCpLoss(evalPoint);
      if (!resolved || resolved.evalConfidence !== "full") break;
      const cpLoss = resolved.cpLoss;
      if (cpLoss === null) break;
      if (cpLoss < CASCADE_PER_MOVE_MIN_CP_LOSS) break;
      totalLoss += cpLoss;
      runEnd++;
    }

    const runLength = runEnd - i;
    if (runLength >= CASCADE_MIN_LENGTH && totalLoss >= CASCADE_TOTAL_MIN_CP_LOSS) {
      const firstMove = ownMoves[i];
      const lastMove = ownMoves[runEnd - 1];
      const causality = checkCausality(gameEval, firstMove.ply, playerColor);
      const afterScore = gates.scoreAfter(lastMove.ply);
      const stillWinning = afterScore !== undefined && afterScore >= STILL_WINNING_CP;
      // Won-game gate, same rule as single flags: a cascade in a won game
      // only matters if the run actually left the player worse.
      const wonButSafe = gates.gameResult === "win" && afterScore !== undefined && afterScore >= 0;
      // Same noise floor as single flags: the run's total must exceed the
      // position's own eval swings (opponent moves only — own plies are
      // excluded inside localVolatility since they carry the signal).
      const noisy = totalLoss <= gates.volatility(lastMove.ply);
      if (causality.heldToEnd && !isAlreadyLost(evalByPly.get(firstMove.ply)) && !stillWinning && !wonButSafe && !noisy) {
        flagged.push(
          buildCascadeFlag(lastMove, ownMoves[i].ply, runLength, Math.round(totalLoss), causality)
        );
      }
      i = runEnd; // don't let the next run overlap this one
    } else {
      i++;
    }
  }

  return flagged;
}

function buildCascadeFlag(
  lastMove: MoveFeature,
  startPly: number,
  sequenceLength: number,
  totalLossCp: number,
  causality: ReturnType<typeof checkCausality>
): FlaggedMove {
  const timeSpentSec = lastMove.timeSpentSec ?? 0;
  const timeRatio = 1;

  const severityBreakdown = computeSeverityBreakdown({
    cpLoss: totalLossCp,
    flagType: "evaluation_cascade",
  });

  return {
    gameId: lastMove.gameId, ply: lastMove.ply, moveNumber: lastMove.moveNumber, san: lastMove.san, color: lastMove.color,
    ratio: Number(timeRatio.toFixed(2)), clockRemainingSec: lastMove.clockRemainingSec ?? 0, gamePhase: lastMove.gamePhase,
    flagType: "evaluation_cascade", timeSpentSec, phaseAvgSec: 0, timeRatio: Number(timeRatio.toFixed(2)),
    cpLoss: totalLossCp, causality, matchedWeaknessId: null,
    mateBefore: null, mateAfter: null,
    styleDeviationScore: 0,
    absoluteAnomalyScore: Math.min(1, totalLossCp / 500),
    severity: severityFromBreakdown(severityBreakdown),
    severityBreakdown,
    pivotMove: null,
    cascadeMeta: { sequenceLength, depthCp: totalLossCp, startPly },
    evalConfidence: "full", // cascade detection only walks moves with real cp-before/after pairs
    explanation: `The position evaluation fell by ${(totalLossCp / 100).toFixed(1)} pawns across ${sequenceLength} consecutive moves and did not recover.`,
  };
}

function buildFlag(
  move: MoveFeature, timeRatio: number, phaseAvg: number, cpLoss: number | null,
  causality: ReturnType<typeof checkCausality>, flagType: FlaggedMove["flagType"], weaknessId: string | null,
  evalConfidence: FlaggedMove["evalConfidence"], mateBefore: number | null, mateAfter: number | null
): FlaggedMove {
  const roundedCpLoss = cpLoss === null ? null : Math.round(cpLoss);
  const mateTransition = roundedCpLoss === null;
  const severityBreakdown = computeSeverityBreakdown({ cpLoss: roundedCpLoss ?? 0, flagType, timeRatio, mateTransition });
  return {
    gameId: move.gameId, ply: move.ply, moveNumber: move.moveNumber, san: move.san, color: move.color,
    ratio: Number(timeRatio.toFixed(2)), clockRemainingSec: move.clockRemainingSec ?? 0, gamePhase: move.gamePhase,
    flagType, timeSpentSec: move.timeSpentSec ?? 0, phaseAvgSec: phaseAvg, timeRatio: Number(timeRatio.toFixed(2)),
    cpLoss: roundedCpLoss, mateBefore, mateAfter, causality, matchedWeaknessId: weaknessId,
    styleDeviationScore: Math.min(1, Math.abs(1 - timeRatio)),
    absoluteAnomalyScore: mateTransition ? 1 : Math.min(1, (cpLoss ?? 0) / 500),
    severity: severityFromBreakdown(severityBreakdown),
    severityBreakdown,
    pivotMove: null, // Phase 3
    cascadeMeta: null, // only tilt_cascade flags (built via buildCascadeFlag) carry this
    evalConfidence,
    explanation: explain(flagType, cpLoss, evalConfidence, mateBefore, mateAfter),
  };
}

/**
 * Phase 2c: multi-factor severity, replacing the old pure-cpLoss formula.
 * evalLoss carries the same weight cpLoss always did; the three bonuses are
 * additive on top, so pure cpLoss cases without any bonus behave exactly
 * as before — a plain collapse/time_paradox flag with no pattern match and
 * mild rush only shifts if the bonuses push it over a bucket boundary.
 */
function computeSeverityBreakdown(opts: {
  cpLoss: number;
  flagType: FlaggedMove["flagType"];
  timeRatio?: number;
  mateTransition?: boolean;
}): FlaggedMove["severityBreakdown"] {
  const evalLoss = Math.round(opts.cpLoss);
  return { evalLoss, mateTransition: opts.mateTransition ?? false, patternMatchBonus: 0, rushBonus: 0, tiltBonus: 0 };
}

function severityFromBreakdown(b: FlaggedMove["severityBreakdown"]): "low" | "medium" | "high" {
  if (b.mateTransition) return "high";
  const score = b.evalLoss + b.patternMatchBonus + b.rushBonus + b.tiltBonus;
  if (score > 200) return "high";
  if (score >= MEDIUM_SEVERITY_MIN_CP_LOSS) return "medium";
  return "low";
}

function explain(
  flagType: FlaggedMove["flagType"],
  cpLoss: number | null,
  evalConfidence: FlaggedMove["evalConfidence"],
  mateBefore: number | null,
  mateAfter: number | null,
): string {
  if (evalConfidence === "mate_only" || evalConfidence === "degraded_mate_only") {
    const caution = evalConfidence === "degraded_mate_only" ? " This is a lower-depth estimate." : "";
    if (mateAfter !== null && mateAfter < 0) return `This move allows a forced mate against you in ${Math.abs(mateAfter)}. The position did not recover by the end of the game.${caution}`;
    if (mateBefore !== null && mateBefore > 0 && mateAfter === null) return `This move gives up a forced mate in ${mateBefore}.${caution}`;
    if (mateBefore !== null && mateAfter !== null) return `The forced-mate distance changed from ${mateLabel(mateBefore)} to ${mateLabel(mateAfter)}.${caution}`;
    return `The engine reported a forced-mate evaluation change.${caution}`;
  }
  const loss = `${((cpLoss ?? 0) / 100).toFixed(1)} pawns`;
  if (flagType === "tilt_cascade" || flagType === "evaluation_cascade") return `The position evaluation fell by ${loss} across a run of consecutive moves and did not recover.`;
  return `This move lost about ${loss} of engine evaluation, and the position did not recover to within half a pawn of its pre-move evaluation by the end of the game.`;
}

function mateLabel(mate: number): string {
  return mate > 0 ? `mate in ${mate} for you` : `mate in ${Math.abs(mate)} against you`;
}
