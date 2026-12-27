import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getRivalriesList } from "@/lib/rivalries/getRivalriesList";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";

export default function SignatureRivalriesPage({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  return <Suspense fallback={<DashboardPageFallback />}><RivalriesPageContent searchParams={searchParams} /></Suspense>;
}

async function RivalriesPageContent({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  const [query, userId] = await Promise.all([searchParams, auth().then((s) => getSessionUserId(s))]);
  if (!userId) return <p className="text-sm text-neutral-400">Sign in to see your rivalries.</p>;
  const source = await resolveSourceFilter(query.source);
  const rivalries = await getRivalriesList(userId, source);
  return <div className="space-y-6 pb-12">
    <PageHeader eyebrow="Progress / matchups" title="Games that make you think" description="Revisit opponents who have challenged you across multiple games and see how each matchup has unfolded." />
    {rivalries.length === 0 ? <Card variant="dashed" className="px-5 py-7 text-sm leading-6 text-neutral-500">No repeated matchups in your archive yet. As you play more games, the interesting rivalries will find their way here.</Card> : (
      <ol className="grid gap-3 sm:grid-cols-2">
        {rivalries.map((rivalry) => <li key={rivalry.opponentUsername.toLowerCase()}>
          <Link href={`/dashboard/signature/rivalries/${encodeURIComponent(rivalry.opponentUsername)}`} className="block transition-colors hover:text-white">
          <Card as="article" variant="muted" className="hover:bg-white/[0.04]">
            <p className="text-sm text-neutral-100">vs {rivalry.opponentUsername}</p>
            <p className="mt-1 text-xs text-neutral-500">{rivalry.wins}W {rivalry.losses}L {rivalry.draws}D</p>
            <p className="mt-2 text-xs text-neutral-400">{rivalry.summary}</p>
          </Card>
          </Link>
        </li>)}
      </ol>
    )}
  </div>;
}
