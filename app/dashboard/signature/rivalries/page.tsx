import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getRivalriesList } from "@/lib/rivalries/getRivalriesList";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";

export default function SignatureRivalriesPage() {
  return <Suspense fallback={<DashboardPageFallback />}><RivalriesPageContent /></Suspense>;
}

async function RivalriesPageContent() {
  const userId = getSessionUserId(await auth());
  if (!userId) return <p className="text-sm text-neutral-400">Sign in to see your rivalries.</p>;
  const rivalries = await getRivalriesList(userId);
  return <div className="space-y-6 pb-12">
    <PageHeader eyebrow="Rivalries" title="Repeated losses" description="Built entirely from your own game history — nothing here is visible to anyone but you." />
    {rivalries.length === 0 ? <Card variant="dashed" className="text-xs text-neutral-500">No repeated losses to one opponent yet.</Card> : (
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
