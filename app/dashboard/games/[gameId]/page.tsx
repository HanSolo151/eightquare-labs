import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import GameReplay from "@/components/board/GameReplay";
import { getEffectiveRatingSignal } from "@/lib/opponent/effectiveRating";
import { getAmbientPaceSignal } from "@/lib/pace/getAmbientPaceSignal";
import AmbientPaceSignal from "@/components/board/AmbientPaceSignal";
import type { EvalPoint } from "@/types";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";

interface GamePageProps {
  params: Promise<{ gameId: string }>;
}

function readEvalPoints(value: unknown): EvalPoint[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): EvalPoint[] => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const point = entry as Partial<EvalPoint>;
    const nullableNumber = (item: unknown) => item === null || (typeof item === "number" && Number.isFinite(item));
    if (!Number.isInteger(point.ply) || !nullableNumber(point.cpBefore) || !nullableNumber(point.cpAfter)
      || !nullableNumber(point.mateBefore) || !nullableNumber(point.mateAfter) || typeof point.depth !== "number") return [];
    return [point as EvalPoint];
  });
}

function summarizeGame(moves: string[], flags: Array<{ ply: number; severity: string; gamePhase: string; cpLoss: number | null }>) {
  if (moves.length === 0) return "No saved moves are available for this game yet.";
  if (flags.length === 0) return `${moves.length} plies · no flagged moves recorded.`;

  const severityRank: Record<string, number> = { low: 0, medium: 1, high: 2 };
  const flagsByPly = new Map<number, (typeof flags)[number]>();
  for (const flag of flags) {
    const current = flagsByPly.get(flag.ply);
    const rankDiff = (severityRank[flag.severity] ?? -1) - (severityRank[current?.severity ?? ""] ?? -1);
    if (!current || rankDiff > 0 || (rankDiff === 0 && (flag.cpLoss ?? -1) > (current.cpLoss ?? -1))) {
      flagsByPly.set(flag.ply, flag);
    }
  }

  const uniqueFlags = [...flagsByPly.values()];
  const phases = ["opening", "middlegame", "endgame"] as const;
  const phaseCounts = phases.map((phase) => uniqueFlags.filter((flag) => flag.gamePhase === phase).length);
  const highestPhaseCount = Math.max(...phaseCounts);
  const leadingPhases = phases.filter((_, index) => phaseCounts[index] === highestPhaseCount);
  const phaseSummary = highestPhaseCount === 0
    ? null
    : leadingPhases.length > 1 ? `split ${leadingPhases.join("/")}` : `mostly ${leadingPhases.join("")}`;
  const highestSwing = uniqueFlags.reduce<(typeof uniqueFlags)[number] | null>((best, flag) =>
    flag.cpLoss !== null && (!best || flag.cpLoss > (best.cpLoss ?? -1)) ? flag : best, null);
  const lossSummary = highestSwing?.cpLoss !== null && highestSwing?.cpLoss !== undefined
    ? `largest loss ${(highestSwing.cpLoss / 100).toFixed(1)} pawns on move ${Math.floor(highestSwing.ply / 2) + 1}`
    : null;
  const highSeverityCount = uniqueFlags.filter((flag) => flag.severity === "high").length;
  const highlights = [
    `${uniqueFlags.length} flagged moves${highSeverityCount ? ` (${highSeverityCount} high)` : ""}`,
    phaseSummary,
    lossSummary,
  ].filter(Boolean);

  return `${moves.length} plies · ${highlights.join(" · ")}.`;
}

type SavedGamePageProps = GamePageProps & { searchParams: Promise<{ ply?: string; spar?: string }> };

export default function SavedGamePage(props: SavedGamePageProps) {
  return <Suspense fallback={<DashboardPageFallback />}><SavedGamePageContent {...props} /></Suspense>;
}

async function SavedGamePageContent({ params, searchParams }: SavedGamePageProps) {
  const [{ gameId }, query, session] = await Promise.all([params, searchParams, auth()]);
  const userId = getSessionUserId(session);
  if (!userId) notFound();

  // Scope the lookup to the authenticated owner. A guessed database id must
  // never expose another account's game.
  const game = await prisma.game.findFirst({
    where: { id: gameId, userId },
    include: { flags: { orderBy: { ply: "asc" } }, eval: { select: { points: true } } },
  });
  if (!game) notFound();
  const [effectiveRating, paceSignal, weaknessRow] = await Promise.all([
    getEffectiveRatingSignal(userId, game.opponentUsername),
    getAmbientPaceSignal(userId, gameId),
    prisma.weaknessProfileRow.findUnique({ where: { userId }, select: { patterns: true } }),
  ]);
  const moves = Array.isArray(game.moves)
    ? game.moves.filter((move): move is string => typeof move === "string")
    : [];
  const requestedPly = query.ply && /^\d+$/.test(query.ply) ? Number.parseInt(query.ply, 10) : 0;
  const initialPly = Number.isSafeInteger(requestedPly) && requestedPly <= moves.length ? requestedPly : 0;
  const patterns = Array.isArray(weaknessRow?.patterns) ? weaknessRow.patterns : [];
  const patternDescriptionById = new Map(patterns.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const pattern = entry as { id?: unknown; description?: unknown };
    return typeof pattern.id === "string" && typeof pattern.description === "string"
      ? [[pattern.id, pattern.description] as const]
      : [];
  }));
  const flags = game.flags.map((flag) => ({
    ply: flag.ply,
    san: flag.san,
    severity: flag.severity,
    flagType: flag.flagType,
    cpLoss: flag.cpLoss,
    mateBefore: flag.mateBefore,
    mateAfter: flag.mateAfter,
    evalConfidence: flag.evalConfidence as "full" | "mate_only" | "degraded" | "degraded_mate_only",
    explanation: flag.explanation,
    timeSpentSec: flag.timeSpentSec,
    phaseAvgSec: flag.phaseAvgSec,
    gamePhase: flag.gamePhase,
    patternDescription: flag.matchedWeaknessId ? patternDescriptionById.get(flag.matchedWeaknessId) ?? null : null,
  }));
  const gameSummary = summarizeGame(moves, flags);

  return (
    <div className="space-y-6 pb-12">
      <Link href="/dashboard/games" className="inline-flex text-xs text-neutral-400 hover:text-white">← Back to games</Link>
      <header className="border-b border-white/10 pb-6">
        {paceSignal && <div className="mb-3"><AmbientPaceSignal signal={paceSignal} /></div>}
        {game.flags.length > 0 && <Link href={`/dashboard/games/${encodeURIComponent(gameId)}/ghost`} className="mb-3 inline-flex text-xs text-amber-300 hover:text-amber-200">See the moment it went wrong →</Link>}
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(240px,0.65fr)] sm:items-center">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-emerald-300">Saved game review</p>
            <h1 className="mt-3 text-2xl font-semibold sm:text-3xl">vs {game.opponentUsername}</h1>
            <p className="mt-2 text-sm text-neutral-400">
              {game.openingName ?? "Opening unavailable"}{game.openingEco ? ` · ${game.openingEco}` : ""}
              {game.lichessCreatedAt && <> · <time dateTime={game.lichessCreatedAt.toISOString()} suppressHydrationWarning>{new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(game.lichessCreatedAt)}</time></>}
              {` · ${game.playerColor} · ${game.result}`}
            </p>
          </div>
          <aside aria-label="Game summary" className="rounded-lg border border-white/10 bg-black/25 px-3.5 py-3 sm:justify-self-end sm:max-w-md">
            <p className="text-[10px] uppercase tracking-[0.2em] text-neutral-500">Game summary</p>
            <p className="mt-1 text-xs leading-5 text-neutral-300">{gameSummary}</p>
          </aside>
        </div>
      </header>
      <GameReplay
        key={`${gameId}:${initialPly}`}
        gameId={gameId}
        initialPly={initialPly}
        autoStartSpar={query.spar === "1"}
        moves={moves}
        flags={flags}
        evalPoints={readEvalPoints(game.eval?.points)}
        playerColor={game.playerColor === "black" ? "black" : "white"}
        maiaRating={game.opponentRating}
        humanRating={game.playerRating}
        opponentUsername={game.opponentUsername}
        effectiveRatingFires={effectiveRating.fires}
      />
    </div>
  );
}
