import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { gameSourceWhere } from "@/lib/dashboard/sourceFilter";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import { isStyleVector, PHASES, type MatchPhase, type PhaseVectorCalibration, type StyleVector, type VectorCalibration } from "@/lib/matching/vectorSchema";
import StyleMatchAnalysis, { type StyleMatchGame } from "@/components/dashboard/StyleMatchAnalysis";
import type { EvalPoint } from "@/types";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";

const PAGE_SIZE = 10;

function jsonNumberArray(value: unknown): number[] | null {
  return Array.isArray(value) && value.every((entry) => typeof entry === "number" && Number.isFinite(entry))
    ? value : null;
}

function readEvalPoints(value: unknown): EvalPoint[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): EvalPoint[] => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return [];
    const point = entry as Partial<EvalPoint>;
    const validNullable = (item: unknown) => item === null || typeof item === "number";
    if (!Number.isInteger(point.ply) || !validNullable(point.cpBefore) || !validNullable(point.cpAfter)
      || !validNullable(point.mateBefore) || !validNullable(point.mateAfter) || typeof point.depth !== "number"
      || !(point.bestMoveUci === null || typeof point.bestMoveUci === "string")) return [];
    return [point as EvalPoint];
  });
}

export default function SignatureStyleMatchPage(props: { searchParams: Promise<{ page?: string; source?: string | string[] }> }) {
  return <Suspense fallback={<DashboardPageFallback />}><SignatureStyleMatchPageContent {...props} /></Suspense>;
}

async function SignatureStyleMatchPageContent({ searchParams }: { searchParams: Promise<{ page?: string; source?: string | string[] }> }) {
  const [session, query] = await Promise.all([auth(), searchParams]);
  const userId = getSessionUserId(session);
  if (!userId) redirect("/login");
  const requestedPage = query.page && /^\d+$/.test(query.page) ? Math.max(1, Number(query.page)) : 1;
  const source = await resolveSourceFilter(query.source);
  const sourceWhere = gameSourceWhere(source);
  const [totalStyleMatchGames, profileRows, calibrationRows] = await Promise.all([
    prisma.game.count({ where: { userId, ...sourceWhere, result: "win" } }),
    prisma.bigshotPhaseProfile.findMany({
      include: { bigshot: { select: { name: true } } },
      orderBy: [{ bigshot: { name: "asc" } }, { phase: "asc" }],
    }),
    prisma.bigshotVectorCalibration.findMany(),
  ]);
  const pages = Math.max(1, Math.ceil(totalStyleMatchGames / PAGE_SIZE));
  const page = Math.min(requestedPage, pages);
  const gameRows = await prisma.game.findMany({
    where: { userId, ...sourceWhere, result: "win" },
    orderBy: [{ lichessCreatedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true, opponentUsername: true, opponentRating: true, playerRating: true, playerColor: true,
      moves: true, clocks: true, clockInitialSec: true, clockIncrementSec: true, openingName: true,
      openingEco: true, rated: true, speed: true, lichessCreatedAt: true,
      eval: { select: { points: true, engineVersion: true, evaluatedAt: true } },
      vanityEvaluationJob: { select: { status: true } },
    },
  });
  const games: StyleMatchGame[] = gameRows.map((game) => ({
    id: game.id,
    opponentUsername: game.opponentUsername,
    opponentRating: game.opponentRating,
    playerRating: game.playerRating,
    playerColor: game.playerColor === "black" ? "black" : "white",
    moves: Array.isArray(game.moves) ? game.moves.filter((move): move is string => typeof move === "string") : [],
    clocks: jsonNumberArray(game.clocks),
    clockInitialSec: game.clockInitialSec,
    clockIncrementSec: game.clockIncrementSec,
    openingName: game.openingName,
    openingEco: game.openingEco,
    rated: game.rated,
    speed: game.speed,
    createdAt: game.lichessCreatedAt?.toISOString() ?? null,
    evaluation: game.eval ? {
      points: readEvalPoints(game.eval.points),
      engineVersion: game.eval.engineVersion,
      evaluatedAt: game.eval.evaluatedAt.toISOString(),
    } : null,
    evaluationStatus: game.vanityEvaluationJob?.status ?? null,
  }));

  const profiles = profileRows.flatMap((row) =>
    PHASES.includes(row.phase as MatchPhase) && isStyleVector(row.vector)
      ? [{ bigshotId: row.bigshotId, bigshotName: row.bigshot.name, phase: row.phase as MatchPhase, vector: row.vector as StyleVector }]
      : [],
  );
  const calibrationEntries = calibrationRows.flatMap((row) =>
    PHASES.includes(row.phase as MatchPhase) && isStyleVector(row.means) && isStyleVector(row.stdDevs)
      ? [[row.phase as MatchPhase, { means: row.means as StyleVector, stdDevs: row.stdDevs as StyleVector, sampleSize: row.sampleSize }] as const]
      : [],
  );
  const calibrationMap = new Map<MatchPhase, PhaseVectorCalibration>(calibrationEntries);
  const calibration = PHASES.every((phase) => calibrationMap.has(phase))
    ? Object.fromEntries(PHASES.map((phase) => [phase, calibrationMap.get(phase)!])) as VectorCalibration
    : null;
  const profileReady = profiles.length === 90 && calibration !== null;

  return <div className="space-y-7 pb-12">
    <PageHeader eyebrow="Progress / style" title="Style Match" description="Explore which historic players share patterns with one of your wins, across the opening, middlegame, and endgame." aside={<span className="text-xs tabular-nums text-neutral-400">{totalStyleMatchGames.toLocaleString()} saved wins</span>} />

    {!profileReady && <Card role="status" className="border-amber-300/20 bg-amber-300/[0.04] text-xs text-amber-100">The style library is not available right now.</Card>}
    {totalStyleMatchGames === 0 ? <Card variant="dashed" className="px-6 py-12 text-center">
      <p className="text-lg">No wins in your archive yet</p>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-neutral-500">Save a few wins to your archive and they&apos;ll be ready to explore here.</p>
      <Button href="/dashboard/games" variant="primary" className="mt-5">Open your games →</Button>
    </Card> : <>
      <StyleMatchAnalysis games={games} profiles={profiles} calibration={profileReady ? calibration : null} />
      {pages > 1 && <nav aria-label="Win pages" className="flex items-center justify-between border-t border-white/10 pt-4 text-sm">
        {page > 1 ? <Link href={`/dashboard/signature/style-match?page=${page - 1}`} className="text-neutral-300 hover:text-white">← Newer wins</Link> : <span className="text-neutral-700">← Newer wins</span>}
        <span className="text-xs tabular-nums text-neutral-500">Page {page} / {pages}</span>
        {page < pages ? <Link href={`/dashboard/signature/style-match?page=${page + 1}`} className="text-neutral-300 hover:text-white">Older wins →</Link> : <span className="text-neutral-700">Older wins →</span>}
      </nav>}
    </>}
  </div>;
}
