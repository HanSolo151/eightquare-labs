export type NodeId = "accuracy" | "blunders" | "tactics" | "time" | "opening" | "endgame";

export interface SkillMapFlag {
  ply: number;
  severity: string;
  cpLoss: number | null;
  mateBefore: number | null;
  mateAfter: number | null;
  clockRemainingSec: number;
  color: string;
}

export interface SkillMapCriticalEval {
  ply: number;
  cpBefore: number | null;
  cpAfter: number | null;
  mateBefore: number | null;
  mateAfter: number | null;
  source: string;
}

export interface SkillMapGame {
  id: string;
  opponentUsername: string;
  result: "win" | "draw" | "loss";
  playerColor: "white" | "black";
  moves: unknown;
  openingName: string | null;
  userRatingAtTime: number | null;
  lichessCreatedAt: Date | null;
  createdAt: Date;
  clocks: unknown;
  eval: { source: string; points: unknown } | null;
  flags: SkillMapFlag[];
  criticalEvals: SkillMapCriticalEval[];
}

export interface WindowGames {
  games: readonly SkillMapGame[];
}

export interface NodeScore {
  score: number | null;
  sampleSize: number;
  confidence: "ok" | "insufficient";
}

export interface SkillNodeDefinition {
  id: NodeId;
  label: string;
  sampleGuard: number;
  computeScore(window: WindowGames): NodeScore;
}

const VALID_EVAL_SOURCES = new Set(["browser_deep_stockfish", "server_stockfish", "lichess_export"]);
const SEVERITY_WEIGHT: Record<string, number> = { minor: 1, low: 1, medium: 3, major: 5, high: 5 };

function movesOf(game: SkillMapGame): string[] {
  return Array.isArray(game.moves) ? game.moves.filter((move): move is string => typeof move === "string") : [];
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

function makeScore(sampleSize: number, guard: number, score: number | null): NodeScore {
  const enough = sampleSize >= guard;
  return { score: enough && score !== null && Number.isFinite(score) ? clamp(score) : null, sampleSize, confidence: enough ? "ok" : "insufficient" };
}

function accuracy(window: WindowGames): NodeScore {
  const losses: number[] = [];
  let samples = 0;
  for (const game of window.games) {
    if (!game.eval || !VALID_EVAL_SOURCES.has(game.eval.source) || !Array.isArray(game.eval.points)) continue;
    const points = game.eval.points.flatMap((raw, index) => {
      const point = recordOf(raw);
      if (!point) return [];
      const ply = typeof point.ply === "number" ? point.ply : index;
      if (ply % 2 !== (game.playerColor === "white" ? 0 : 1)) return [];
      const before = point.cpBefore;
      const after = point.cpAfter;
      if (typeof before !== "number" || typeof after !== "number") return [];
      return [Math.max(0, before - after)];
    });
    if (points.length === 0) continue;
    samples++;
    losses.push(...points);
  }
  const average = losses.length ? losses.reduce((sum, loss) => sum + loss, 0) / losses.length : null;
  const score = average === null ? null : 100 - clamp(Math.log10(average + 10) * 25);
  return makeScore(samples, 5, score);
}

function blunders(window: WindowGames): NodeScore {
  const samples = window.games.length;
  const weighted = window.games.reduce((sum, game) => sum + game.flags
    .filter((flag) => flag.color === game.playerColor)
    .reduce((gameSum, flag) => gameSum + (SEVERITY_WEIGHT[flag.severity.toLowerCase()] ?? 0), 0), 0);
  return makeScore(samples, 5, 100 - (weighted / Math.max(samples, 1)) * 5);
}

function tactics(window: WindowGames): NodeScore {
  const samples = window.games.length;
  const tacticalFlags = window.games.reduce((sum, game) => sum + game.flags.filter((flag) =>
    flag.color === game.playerColor && (flag.mateBefore !== null || flag.mateAfter !== null || (flag.cpLoss ?? 0) >= 300)
  ).length, 0);
  return makeScore(samples, 5, 100 - (tacticalFlags / Math.max(samples, 1)) * 100);
}

function time(window: WindowGames): NodeScore {
  const samples = window.games.filter((game) => Array.isArray(game.clocks) || game.flags.length > 0);
  const lossesInScramble = samples.filter((game) => {
    if (game.result !== "loss") return false;
    if (game.flags.some((flag) => flag.color === game.playerColor && flag.clockRemainingSec < 30)) return true;
    if (!Array.isArray(game.clocks)) return false;
    const userClocks = game.clocks.filter((clock, ply) => ply % 2 === (game.playerColor === "white" ? 0 : 1));
    const lastClock = userClocks.at(-1);
    return typeof lastClock === "number" && lastClock >= 0 && lastClock < 3000;
  }).length;
  return makeScore(samples.length, 10, 100 - (lossesInScramble / Math.max(samples.length, 1)) * 200);
}

function resultValue(result: SkillMapGame["result"]): number {
  return result === "win" ? 1 : result === "draw" ? 0.5 : 0;
}

function opening(window: WindowGames): NodeScore {
  const eligible = window.games.filter((game) => movesOf(game).length >= 30);
  const score = eligible.length ? eligible.reduce((sum, game) => sum + resultValue(game.result), 0) / eligible.length * 100 : null;
  return makeScore(eligible.length, 10, score);
}

function endgame(window: WindowGames): NodeScore {
  const eligible = window.games.filter((game) => movesOf(game).length >= 80);
  const score = eligible.length ? eligible.reduce((sum, game) => sum + resultValue(game.result), 0) / eligible.length * 100 : null;
  return makeScore(eligible.length, 5, score);
}

export const NODE_DEFINITIONS: readonly SkillNodeDefinition[] = [
  { id: "accuracy", label: "Accuracy", sampleGuard: 5, computeScore: accuracy },
  { id: "blunders", label: "Blunders", sampleGuard: 5, computeScore: blunders },
  { id: "tactics", label: "Tactics", sampleGuard: 5, computeScore: tactics },
  { id: "time", label: "Time", sampleGuard: 10, computeScore: time },
  { id: "opening", label: "Opening", sampleGuard: 10, computeScore: opening },
  { id: "endgame", label: "Endgame", sampleGuard: 5, computeScore: endgame },
];

export const NODE_BY_ID = Object.fromEntries(NODE_DEFINITIONS.map((node) => [node.id, node])) as Record<NodeId, SkillNodeDefinition>;

export function computeNodeScores(games: readonly SkillMapGame[]): Record<NodeId, NodeScore> {
  const window = { games };
  return Object.fromEntries(NODE_DEFINITIONS.map((node) => [node.id, node.computeScore(window)])) as Record<NodeId, NodeScore>;
}

export function scoreColor(score: number | null): string {
  if (score === null) return "hsl(0 0% 95%)";
  const value = clamp(score);
  return `hsl(${120} ${value}% ${95 - value * 0.45}%)`;
}
