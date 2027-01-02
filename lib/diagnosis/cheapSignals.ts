import type { LichessRawGame } from "../lichess/fetchGames";

export type DiagnosisResult = "win" | "draw" | "loss";
export type DiagnosisConfidence = "high" | "insufficient";

/** Compact, player-relative game data used by the public, eval-free diagnosis. */
export interface LichessGame {
  id: string;
  result: DiagnosisResult;
  color: "white" | "black";
  opening: string | null;
  speed: string | null;
  playerRating: number | null;
  moveCount: number;
  clocks: number[] | null;
  clockInitialSec: number | null;
  clockIncrementSec: number;
  status: string | null;
  createdAt: number | null;
}

export interface DiagnosisInsight {
  type:
    | "opening_performance"
    | "time_scramble"
    | "clock_burn"
    | "loss_length"
    | "rating_trajectory"
    | "resignation_rate"
    | "first_move_latency";
  headline: string;
  detail: string;
  sampleSize: number;
  confidence: DiagnosisConfidence;
}

const MIN_OPENING_GAMES = 5;
const MIN_CLOCK_GAMES = 8;
const MIN_OUTCOME_GAMES = 5;
const MIN_RATING_GAMES = 8;
const MIN_RESIGNATION_LOSSES = 8;
const FIRST_MOVE_QUICK_SEC = 2;
const SCRAMBLE_SECONDS = 30;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function nonEmptyText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function playerName(player: unknown): string | null {
  if (!isRecord(player)) return null;
  const user = isRecord(player.user) ? player.user : null;
  return nonEmptyText(user?.name) ?? nonEmptyText(user?.id) ?? nonEmptyText(player.name) ?? nonEmptyText(player.id);
}

function safeClockArray(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (!value.every((clock) => typeof clock === "number" && Number.isFinite(clock) && clock >= 0)) return null;
  return value as number[];
}

function moveCount(raw: Record<string, unknown>): number {
  if (typeof raw.moves === "string") return raw.moves.trim() ? raw.moves.trim().split(/\s+/).length : 0;
  const turns = finiteNumber(raw.turns);
  return turns === null ? 0 : Math.max(0, Math.floor(turns));
}

/** Convert Lichess's export records into compact data relative to the username. */
export function normalizeLichessGames(rawGames: LichessRawGame[], username: string): LichessGame[] {
  const target = username.trim().toLocaleLowerCase();
  if (!target) return [];
  const normalized: LichessGame[] = [];

  for (const raw of rawGames) {
    if (!isRecord(raw) || typeof raw.id !== "string" || !isRecord(raw.players)) continue;
    const players = raw.players;
    const white = players.white;
    const black = players.black;
    const whiteName = playerName(white)?.toLocaleLowerCase();
    const blackName = playerName(black)?.toLocaleLowerCase();
    const color = whiteName === target ? "white" : blackName === target ? "black" : null;
    if (!color) continue;

    const status = nonEmptyText(raw.status) ?? nonEmptyText(raw.termination);
    const winner = raw.winner === "white" || raw.winner === "black" ? raw.winner : null;
    const normalizedStatus = status?.toLocaleLowerCase();
    if (normalizedStatus && ["aborted", "nostart", "no start", "cheat", "started", "created", "ongoing"].includes(normalizedStatus)) continue;
    if (!status && winner === null) continue;
    const result: DiagnosisResult = status?.toLocaleLowerCase() === "draw" || winner === null
      ? "draw"
      : winner === color ? "win" : "loss";
    const player = color === "white" ? white : black;
    const opening = isRecord(raw.opening) ? nonEmptyText(raw.opening.name) : null;
    const clock = isRecord(raw.clock) ? raw.clock : {};
    const clocks = safeClockArray(raw.clocks);

    normalized.push({
      id: raw.id,
      result,
      color,
      opening,
      speed: nonEmptyText(raw.speed) ?? nonEmptyText(raw.perf),
      playerRating: isRecord(player) ? finiteNumber(player.rating) : null,
      moveCount: moveCount(raw),
      clocks,
      clockInitialSec: finiteNumber(clock.initial),
      clockIncrementSec: finiteNumber(clock.increment) ?? 0,
      status,
      createdAt: finiteNumber(raw.createdAt),
    });
  }
  return normalized;
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function score(results: DiagnosisResult[]): number {
  return results.reduce((sum, result) => sum + (result === "win" ? 1 : result === "draw" ? 0.5 : 0), 0);
}

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function userClockAtPly(game: LichessGame, ply: number): number | null {
  if (!game.clocks || ply < 0 || ply >= game.clocks.length) return null;
  const moveColor = ply % 2 === 0 ? "white" : "black";
  if (moveColor !== game.color) return null;
  return game.clocks[ply] / 100;
}

function userMoveClockSpend(game: LichessGame, userMoveIndex: number): number | null {
  if (!game.clocks || game.clockInitialSec === null) return null;
  const ply = (game.color === "white" ? 0 : 1) + userMoveIndex * 2;
  const after = userClockAtPly(game, ply);
  if (after === null) return null;
  const previousPly = ply - 2;
  const before = previousPly < 0 ? game.clockInitialSec : userClockAtPly(game, previousPly);
  if (before === null) return null;
  return Math.max(0, before - after + game.clockIncrementSec);
}

function openingInsight(games: LichessGame[]): DiagnosisInsight {
  const groups = new Map<string, DiagnosisResult[]>();
  for (const game of games) {
    if (!game.opening) continue;
    const group = groups.get(game.opening) ?? [];
    group.push(game.result);
    groups.set(game.opening, group);
  }
  const eligible = [...groups.entries()].filter(([, results]) => results.length >= MIN_OPENING_GAMES);
  const mostCommon = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0];
  const worst = eligible.length >= 2
    ? eligible.sort((a, b) => score(a[1]) / a[1].length - score(b[1]) / b[1].length || b[1].length - a[1].length)[0]
    : undefined;
  if (!worst) {
    return {
      type: "opening_performance",
      headline: "Your opening patterns are still taking shape.",
      detail: mostCommon ? `${mostCommon[0]} is your most common opening (n=${mostCommon[1].length}); at least two openings need five games each for a reliable score comparison.` : "Opening names are not available in enough recent games to compare them yet.",
      sampleSize: mostCommon?.[1].length ?? 0,
      confidence: "insufficient",
    };
  }
  const [name, results] = worst;
  const whiteGames = games.filter((game) => game.color === "white");
  const blackGames = games.filter((game) => game.color === "black");
  const colorText = whiteGames.length >= MIN_OPENING_GAMES && blackGames.length >= MIN_OPENING_GAMES
    ? ` Overall score is ${formatPercent(score(whiteGames.map((game) => game.result)) / whiteGames.length)} as White and ${formatPercent(score(blackGames.map((game) => game.result)) / blackGames.length)} as Black.`
    : " Color comparison needs at least five games on each side.";
  return {
    type: "opening_performance",
    headline: `Your lowest-scoring opening is ${name}.`,
    detail: `You scored ${formatPercent(score(results) / results.length)} across ${results.length} games there. ${mostCommon ? `Your most-played opening is ${mostCommon[0]} (n=${mostCommon[1].length}).` : ""}${colorText}`,
    sampleSize: results.length,
    confidence: "high",
  };
}

function timeScrambleInsight(games: LichessGame[]): DiagnosisInsight {
  const losses = games.filter((game) => game.result === "loss");
  const clockedLosses = losses.filter((game) => game.clocks !== null && game.clocks.length > 0);
  const scrambleLosses = clockedLosses.filter((game) => {
    const isTimeForfeit = /out.?of.?time|timeout|time forfeit|flagfall/i.test(game.status ?? "");
    const ownPlies = game.color === "white" ? game.clocks!.filter((_, index) => index % 2 === 0) : game.clocks!.filter((_, index) => index % 2 === 1);
    const lastClock = ownPlies.at(-1);
    return isTimeForfeit || (lastClock !== undefined && lastClock / 100 < SCRAMBLE_SECONDS);
  });
  const confidence: DiagnosisConfidence = clockedLosses.length >= MIN_CLOCK_GAMES ? "high" : "insufficient";
  return {
    type: "time_scramble",
    headline: confidence === "high" ? `${formatPercent(scrambleLosses.length / clockedLosses.length)} of your clocked losses reached a time scramble.` : "There is not enough clocked loss data to assess time scrambles yet.",
    detail: `${scrambleLosses.length} of ${clockedLosses.length} losses with clock data ended on time or below 30 seconds on your final recorded move. This is a clock pattern, not an engine judgment about the position.`,
    sampleSize: clockedLosses.length,
    confidence,
  };
}

function clockBurnInsight(games: LichessGame[]): DiagnosisInsight {
  const ratios: number[] = [];
  for (const game of games) {
    if (!game.clocks || game.clockInitialSec === null || game.clockInitialSec <= 0) continue;
    const spends: number[] = [];
    for (let i = 0; i < 10; i++) {
      const spent = userMoveClockSpend(game, i);
      if (spent === null) break;
      spends.push(spent);
    }
    if (spends.length === 10) ratios.push(spends.reduce((sum, item) => sum + item, 0) / game.clockInitialSec);
  }
  const confidence: DiagnosisConfidence = ratios.length >= MIN_CLOCK_GAMES ? "high" : "insufficient";
  const burn = ratios.length ? mean(ratios) : 0;
  return {
    type: "clock_burn",
    headline: confidence === "high" ? `You spend about ${formatPercent(burn)} of your starting clock in your first ten moves.` : "There is not enough clock data to map your opening pace yet.",
    detail: `Based on ${ratios.length} games with at least five recorded opening moves. Clock spent includes increment time and does not measure move quality.`,
    sampleSize: ratios.length,
    confidence,
  };
}

function lossLengthInsight(games: LichessGame[]): DiagnosisInsight {
  const wins = games.filter((game) => game.result === "win" && game.moveCount > 0);
  const losses = games.filter((game) => game.result === "loss" && game.moveCount > 0);
  const sampleSize = wins.length + losses.length;
  const confidence: DiagnosisConfidence = wins.length >= MIN_OUTCOME_GAMES && losses.length >= MIN_OUTCOME_GAMES ? "high" : "insufficient";
  const winLength = wins.length ? mean(wins.map((game) => Math.ceil(game.moveCount / 2))) : 0;
  const lossLength = losses.length ? mean(losses.map((game) => Math.ceil(game.moveCount / 2))) : 0;
  return {
    type: "loss_length",
    headline: confidence === "high" ? `Your losses average ${lossLength.toFixed(1)} moves; your wins average ${winLength.toFixed(1)}.` : "There are not enough wins and losses to compare game length yet.",
    detail: `Compared ${wins.length} wins and ${losses.length} losses. Game length is a broad pattern and does not by itself explain why a result happened.`,
    sampleSize,
    confidence,
  };
}

function ratingTrajectoryInsight(games: LichessGame[]): DiagnosisInsight {
  const groups = new Map<string, Array<{ rating: number; createdAt: number | null }>>();
  for (const game of games) {
    if (!game.speed || game.playerRating === null) continue;
    const group = groups.get(game.speed) ?? [];
    group.push({ rating: game.playerRating, createdAt: game.createdAt });
    groups.set(game.speed, group);
  }
  const eligible = [...groups.entries()].filter(([, rows]) => rows.length >= MIN_RATING_GAMES)
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  if (!eligible.length) {
    const sampleSize = Math.max(0, ...[...groups.values()].map((rows) => rows.length));
    return { type: "rating_trajectory", headline: "There is not enough rating history in one time control to show a trend yet.", detail: "Rating changes are grouped by time control so rapid, blitz, and other pools are not mixed.", sampleSize, confidence: "insufficient" };
  }
  const [speed, rows] = eligible[0];
  const ordered = [...rows].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  const first = ordered[0].rating;
  const last = ordered.at(-1)!.rating;
  const delta = last - first;
  return {
    type: "rating_trajectory",
    headline: `Your ${speed} rating moved ${delta >= 0 ? "up" : "down"} ${Math.abs(delta)} points across the sampled games.`,
    detail: `Compared ${rows.length} recorded ratings from oldest to newest. This is a historical trend, not a forecast of future rating.`,
    sampleSize: rows.length,
    confidence: "high",
  };
}

function resignationInsight(games: LichessGame[]): DiagnosisInsight {
  const losses = games.filter((game) => game.result === "loss");
  const confidence: DiagnosisConfidence = losses.length >= MIN_RESIGNATION_LOSSES ? "high" : "insufficient";
  const resignations = losses.filter((game) => /^resign(?:ation)?$/i.test(game.status ?? "")).length;
  return {
    type: "resignation_rate",
    headline: confidence === "high" ? `You resigned in ${formatPercent(resignations / losses.length)} of your sampled losses.` : "There are not enough losses to estimate your resignation pattern yet.",
    detail: `Counted ${resignations} resigned losses across ${losses.length} total losses. Lichess termination labels are used as reported.`,
    sampleSize: losses.length,
    confidence,
  };
}

function firstMoveLatencyInsight(games: LichessGame[]): DiagnosisInsight {
  const firstMoves = games.map((game) => userMoveClockSpend(game, 0)).filter((value): value is number => value !== null);
  const quick = firstMoves.filter((seconds) => seconds < FIRST_MOVE_QUICK_SEC).length;
  const confidence: DiagnosisConfidence = firstMoves.length >= MIN_CLOCK_GAMES ? "high" : "insufficient";
  return {
    type: "first_move_latency",
    headline: confidence === "high"
      ? `${formatPercent(quick / firstMoves.length)} of your recorded first moves took under two seconds.`
      : "There is not enough first-move clock data to describe this habit yet.",
    detail: `Based on ${firstMoves.length} games with a recorded first move; under two seconds is counted as quick.`,
    sampleSize: firstMoves.length,
    confidence,
  };
}

/**
 * Return a stable set of public, eval-free behavioral signals. Every signal
 * carries its own sample size and only makes a claim after its threshold.
 */
export function computeCheapSignals(games: LichessGame[]): DiagnosisInsight[] {
  return [
    openingInsight(games),
    timeScrambleInsight(games),
    clockBurnInsight(games),
    lossLengthInsight(games),
    ratingTrajectoryInsight(games),
    resignationInsight(games),
    firstMoveLatencyInsight(games),
  ];
}

const INSIGHT_PRIORITY: DiagnosisInsight["type"][] = [
  "opening_performance", "time_scramble", "clock_burn", "loss_length",
  "rating_trajectory", "resignation_rate", "first_move_latency",
];

/** Select one stable insight for the claim screen, preferring sample-backed signals. */
export function selectDiagnosisInsight(signals: DiagnosisInsight[]): DiagnosisInsight | undefined {
  const confident = signals.filter((signal) => signal.confidence === "high");
  const pool = confident.length > 0 ? confident : signals;
  return [...pool].sort((a, b) =>
    Number(b.confidence === "high") - Number(a.confidence === "high")
    || INSIGHT_PRIORITY.indexOf(a.type) - INSIGHT_PRIORITY.indexOf(b.type)
    || b.sampleSize - a.sampleSize,
  )[0];
}


