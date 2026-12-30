import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getGhostMoment } from "@/lib/ghost/getGhostMoment";
import { getSparQueue } from "@/lib/dashboard/getSparQueue";
import { gameSourceWhere } from "@/lib/dashboard/sourceFilter";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import { getNearMisses } from "@/lib/ghost/getNearMisses";
import GhostReplay from "@/components/board/GhostReplay";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Pill from "@/components/ui/Pill";

export default function PracticePage({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  return <Suspense fallback={<DashboardPageFallback />}><DashboardPageContent searchParams={searchParams} /></Suspense>;
}

async function DashboardPageContent({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  const [query, session] = await Promise.all([searchParams, auth()]);
  const userId = getSessionUserId(session);
  if (!userId) return <p className="text-sm text-mute">Sign in to continue.</p>;
  const source = await resolveSourceFilter(query.source);
  const sourceWhere = gameSourceWhere(source);

  const [recentGame, progress, nearMisses] = await Promise.all([
    prisma.game.findFirst({
      where: {
        userId,
        ...sourceWhere,
        OR: [
          { playerColor: "white", flags: { some: { color: "white" } } },
          { playerColor: "black", flags: { some: { color: "black" } } },
        ],
      },
      orderBy: [{ lichessCreatedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      select: { id: true },
    }),
    getSparQueue(userId, 8, source),
    getNearMisses(userId),
  ]);
  const moment = recentGame ? await getGhostMoment(userId, recentGame.id) : null;

  return <div className="space-y-6 pb-12">
    {moment ? <section>
      <GhostReplay key={`${moment.gameId}:${moment.ply}`} moment={moment} nearMisses={nearMisses} showPageHeader startHref={`/dashboard/games/${encodeURIComponent(moment.gameId)}/ghost?ply=${moment.ply}`} />
    </section> : <>
      <PageHeader eyebrow="Play" title="Replay a position" description="Return to a moment from one of your games, play another line, and notice what the position has to teach you." />
      <Card variant="dashed" className="px-5 py-7"><h2 className="text-base font-medium text-ink">Your practice list is ready when you are.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-mute">Import a few games to find positions to revisit, or jump into a daily puzzle while your archive is getting started.</p><Button href="/dashboard/practice/daily" variant="primary" className="mt-4">Try today&apos;s puzzle <span aria-hidden="true">?</span></Button></Card>
    </>}

    <div className={progress.items.length > 0 ? "grid items-start gap-6 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]" : ""}>
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-mute">Your practice rhythm</p>
          <h2 className="mt-1 text-lg font-medium text-ink">{!progress.trackingAvailable ? "Practice history is unavailable" : progress.flagged ? `${progress.resolved} of ${progress.flagged} positions revisited` : "Your first position is waiting"}</h2>
        </div>
        {progress.trackingAvailable && <p className="font-mono text-xs tabular-nums text-mute">{progress.total} to revisit</p>}
      </div>
      {progress.trackingAvailable ? <>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-panel" role="progressbar" aria-label="Personal flagged-position progress" aria-valuemin={0} aria-valuemax={Math.max(progress.flagged, 1)} aria-valuenow={progress.resolved}>
          <div className="h-full rounded-full bg-pos transition-[width]" style={{ width: `${progress.flagged ? (progress.resolved / progress.flagged) * 100 : 0}%` }} />
        </div>
        <p className="mt-2 text-[11px] leading-5 text-mute">Positions you have explored in Daily Puzzle and spar. A useful reminder of the ideas you have spent time with.</p>
      </> : <p className="mt-2 text-[11px] leading-5 text-mute">Practice history is unavailable just now. You can still explore the positions below.</p>}
    </Card>

    {progress.items.length > 0 && <Card>
      <p className="text-xs uppercase tracking-widest text-mute">Positions to revisit</p>
      <p className="mt-1 text-xs text-mute">Resolved positions are hidden from this list.</p>
      <ol className="mt-3 divide-y divide-line">
        {progress.items.map((item) => <li key={`${item.gameId}:${item.ply}`}>
          <Link href={`/dashboard/games/${encodeURIComponent(item.gameId)}/ghost?ply=${item.ply}`} className="flex items-center justify-between gap-3 py-3 text-sm text-ink hover:text-ink">
            <span>{item.summary}</span>
            <Pill variant={item.severity === "high" ? "negative" : item.severity === "medium" ? "primary" : "info"}>{item.severity}</Pill>
          </Link>
        </li>)}
      </ol>
      {progress.total > progress.items.length && <p className="mt-2 text-xs text-mute">Showing {progress.items.length} of {progress.total} positions to revisit.</p>}
    </Card>}
    </div>

    <p className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-mute">
      <Link href="/dashboard/practice/daily" className="hover:text-ink">Try today&apos;s puzzle →</Link>
      <Link href="/dashboard/signature" className="hover:text-ink">Explore your progress →</Link>
    </p>
  </div>;
}
