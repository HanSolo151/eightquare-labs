import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getGhostMoment } from "@/lib/ghost/getGhostMoment";
import { getSparQueue } from "@/lib/dashboard/getSparQueue";
import { getNearMisses } from "@/lib/ghost/getNearMisses";
import GhostReplay from "@/components/board/GhostReplay";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Pill from "@/components/ui/Pill";

export default function PracticePage() {
  return <Suspense fallback={<DashboardPageFallback />}><DashboardPageContent /></Suspense>;
}

async function DashboardPageContent() {
  const session = await auth();
  const userId = getSessionUserId(session);
  if (!userId) return <p className="text-sm text-neutral-400">Sign in to continue.</p>;

  const [recentGame, progress, nearMisses] = await Promise.all([
    prisma.game.findFirst({
      where: {
        userId,
        OR: [
          { playerColor: "white", flags: { some: { color: "white" } } },
          { playerColor: "black", flags: { some: { color: "black" } } },
        ],
      },
      orderBy: [{ lichessCreatedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      select: { id: true },
    }),
    getSparQueue(userId),
    getNearMisses(userId),
  ]);
  const moment = recentGame ? await getGhostMoment(userId, recentGame.id) : null;

  return <div className="space-y-6 pb-12">
    <PageHeader eyebrow="Practice" title="Practice queue" description="Review unresolved flagged positions, then play them against Maia or an available opponent mimic." />

    {moment ? <section>
      <GhostReplay key={`${moment.gameId}:${moment.ply}`} moment={moment} nearMisses={nearMisses} />
      <div className="mt-5">
        <Button href={`/dashboard/games/${encodeURIComponent(moment.gameId)}/ghost?ply=${moment.ply}`} variant="primary" size="md">Start this spar</Button>
      </div>
    </section> : <Card variant="dashed" className="text-xs text-neutral-500">No flagged moments yet. Sync and analyze some games first.</Card>}

    <Card>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-neutral-500">Your practice progress</p>
          <h2 className="mt-1 text-lg font-medium text-neutral-100">{!progress.trackingAvailable ? "Progress tracking is unavailable" : progress.flagged ? `${progress.resolved} of ${progress.flagged} flagged positions marked resolved` : "No flagged positions yet"}</h2>
        </div>
        {progress.trackingAvailable && <p className="font-mono text-xs tabular-nums text-neutral-400">{progress.total} to revisit</p>}
      </div>
      {progress.trackingAvailable ? <>
        <div className="mt-3 h-1.5 overflow-hidden rounded-lg bg-white/10" role="progressbar" aria-label="Personal flagged-position progress" aria-valuemin={0} aria-valuemax={Math.max(progress.flagged, 1)} aria-valuenow={progress.resolved}>
          <div className="h-full rounded-lg bg-emerald-300 transition-[width]" style={{ width: `${progress.flagged ? (progress.resolved / progress.flagged) * 100 : 0}%` }} />
        </div>
        <p className="mt-2 text-[11px] leading-5 text-neutral-500">Personal checklist across Daily Puzzle and spar. A resolved marker tracks practice activity; it does not verify skill or whether Stockfish assist was used.</p>
      </> : <p className="mt-2 text-[11px] leading-5 text-amber-200/80">The database is missing practice-tracking tables. Flagged positions remain available below; apply the pending Prisma migrations to restore progress and resolved-position tracking.</p>}
    </Card>

    {progress.items.length > 0 && <Card>
      <p className="text-xs uppercase tracking-widest text-neutral-500">Positions to revisit</p>
      <p className="mt-1 text-xs text-neutral-500">Resolved positions are hidden from this list.</p>
      <ol className="mt-3 divide-y divide-white/10">
        {progress.items.map((item) => <li key={`${item.gameId}:${item.ply}`}>
          <Link href={`/dashboard/games/${encodeURIComponent(item.gameId)}/ghost?ply=${item.ply}`} className="flex items-center justify-between gap-3 py-3 text-sm text-neutral-200 hover:text-white">
            <span>{item.summary}</span>
            <Pill variant={item.severity === "high" ? "negative" : item.severity === "medium" ? "primary" : "info"}>{item.severity}</Pill>
          </Link>
        </li>)}
      </ol>
      {progress.total > progress.items.length && <p className="mt-2 text-xs text-neutral-500">Showing {progress.items.length} of {progress.total} positions to revisit.</p>}
    </Card>}

    <p className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-neutral-500">
      <Link href="/dashboard/practice/daily" className="hover:text-white">Try today&apos;s puzzle →</Link>
      <Link href="/dashboard/signature" className="hover:text-white">View your dossier →</Link>
    </p>
  </div>;
}
