import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getGhostMoment } from "@/lib/ghost/getGhostMoment";
import GhostReplay from "@/components/board/GhostReplay";
import { getNearMisses } from "@/lib/ghost/getNearMisses";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";

type GhostReplayPageProps = { params: Promise<{ gameId: string }>; searchParams: Promise<{ ply?: string }> };

export default function GhostReplayPage(props: GhostReplayPageProps) {
  return <Suspense fallback={<DashboardPageFallback />}><GhostReplayPageContent {...props} /></Suspense>;
}

async function GhostReplayPageContent({ params, searchParams }: GhostReplayPageProps) {
  const [{ gameId }, query, session] = await Promise.all([params, searchParams, auth()]);
  const userId = getSessionUserId(session);
  if (!userId) notFound();
  // Absent means the game's worst flag. A supplied but invalid ply is a
  // bad target and must not silently fall back to a different position.
  let requestedPly: number | undefined;
  if (query.ply !== undefined) {
    if (!/^\d+$/.test(query.ply) || Number(query.ply) >= 600) notFound();
    requestedPly = Number.parseInt(query.ply, 10);
  }
  const [moment, nearMisses] = await Promise.all([
    getGhostMoment(userId, gameId, requestedPly),
    getNearMisses(userId),
  ]);
  if (!moment) notFound();

  return <div className="space-y-6 pb-12">
    <Link href={`/dashboard/games/${encodeURIComponent(gameId)}`} className="inline-flex text-xs text-neutral-400 hover:text-white">← Back to game</Link>
    <PageHeader eyebrow="Ghost replay" title="The moment it went wrong" description={`Move ${Math.floor(moment.ply / 2) + 1}, vs ${moment.opponentUsername} · ${moment.cpLoss === null ? "forced-mate evaluation" : `${Math.round(moment.cpLoss)} cp loss`}`} />
    <GhostReplay key={`${moment.gameId}:${moment.ply}`} moment={moment} nearMisses={nearMisses} />
  </div>;
}
