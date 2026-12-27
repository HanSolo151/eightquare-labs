import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getRivalryDetail } from "@/lib/rivalries/getRivalryDetail";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";
import Pill from "@/components/ui/Pill";
import BlindSpotHeatmap from "@/components/dashboard/BlindSpotHeatmap";
import PositionSpar from "@/components/board/PositionSpar";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";

type RivalryDetailPageProps = { params: Promise<{ opponentUsername: string }>; searchParams: Promise<{ source?: string | string[] }> };

export default function SignatureRivalryDetailPage(props: RivalryDetailPageProps) {
  return <Suspense fallback={<DashboardPageFallback />}><RivalryDetailPageContent {...props} /></Suspense>;
}

async function RivalryDetailPageContent({ params, searchParams }: RivalryDetailPageProps) {
  const [{ opponentUsername }, query, session] = await Promise.all([params, searchParams, auth()]);
  const userId = getSessionUserId(session);
  if (!userId) notFound();
  if (!/^[a-zA-Z0-9_-]{1,30}$/.test(opponentUsername)) notFound();
  const source = await resolveSourceFilter(query.source);
  const detail = await getRivalryDetail(userId, opponentUsername, source);
  if (!detail) notFound();

  return <div className="space-y-6 pb-12">
    <Link href="/dashboard/signature/rivalries" className="inline-flex text-xs text-neutral-400 hover:text-white">← Back to rivalries</Link>
    <PageHeader eyebrow="Rivalry detail" title={`vs ${detail.opponentUsername}`} description={`${detail.wins}W ${detail.losses}L ${detail.draws}D · current streak: ${detail.streak?.count ?? 0} ${detail.streak?.result ?? "games"}`} />
    <Card variant="muted" className="p-5">
      <p className="text-xs uppercase tracking-widest text-neutral-500">Patterns across your games</p>
      <p className="mb-4 mt-1 text-xs text-neutral-500">Explore the board positions where engine review markers appeared in this matchup.</p>
      <BlindSpotHeatmap data={detail.heatmap} />
    </Card>
    <Card variant="muted" className="p-5">
      <p className="text-xs uppercase tracking-widest text-neutral-500">Openings against this opponent</p>
      {detail.openings.length === 0 ? <p className="mt-3 text-xs text-neutral-500">No qualifying openings yet.</p> : (
        <ol className="mt-4 divide-y divide-white/10">
          {detail.openings.map((opening) => <li key={opening.eco ?? opening.name} className="flex justify-between gap-4 py-3 text-sm text-neutral-200"><span>{opening.name}</span><Pill variant={opening.badge === "danger" ? "negative" : opening.badge === "shaky" ? "primary" : "positive"}>{opening.badge} · {opening.gamesPlayed} games</Pill></li>)}
        </ol>
      )}
    </Card>
    {detail.effectiveRatingFires && <Pill variant="accentSecondary">Matchup history has enough rated games to inform opponent-specific spar.</Pill>}
    {detail.dangerMove && <Card variant="muted" className="p-5">
      <p className="text-xs uppercase tracking-widest text-neutral-500">Try another line from a key position</p>
      <div className="mt-4 max-w-[420px]">
        <PositionSpar fen={detail.dangerMove.fen} humanColor={detail.dangerMove.playerColor} maiaRating={detail.dangerMove.maiaRating} humanRating={detail.dangerMove.humanRating} opponentUsername={detail.dangerMove.opponentUsername} effectiveRatingFires={detail.effectiveRatingFires} resolution={{ gameId: detail.dangerMove.gameId, ply: detail.dangerMove.ply }} />
      </div>
    </Card>}
  </div>;
}
