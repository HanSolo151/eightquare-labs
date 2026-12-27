import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getOpeningDrilldown } from "@/lib/openings/getOpeningDrilldown";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import { OpeningDrilldownClient } from "@/components/dashboard/OpeningDrilldownClient";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";

type OpeningDrilldownPageProps = { params: Promise<{ eco: string }>; searchParams: Promise<{ source?: string | string[] }> };

export default function PracticeOpeningDrilldownPage(props: OpeningDrilldownPageProps) {
  return <Suspense fallback={<DashboardPageFallback />}><OpeningDrilldownPageContent {...props} /></Suspense>;
}

async function OpeningDrilldownPageContent({ params, searchParams }: OpeningDrilldownPageProps) {
  const [{ eco }, query, session] = await Promise.all([params, searchParams, auth()]);
  const userId = getSessionUserId(session);
  if (!userId) notFound();
  if (!/^[A-E]\d{2}$/i.test(eco)) notFound();
  const source = await resolveSourceFilter(query.source);
  const data = await getOpeningDrilldown(userId, eco.toUpperCase(), source);
  if (!data) notFound();
  const initialNode = data.dangerMove ?? data.nodes[0] ?? null;

  return <div className="space-y-6 pb-12">
    <Link href="/dashboard/practice/openings" className="inline-flex text-xs text-neutral-400 hover:text-white">← Back to openings</Link>
    <PageHeader eyebrow="Play / opening path" title={data.openingName ?? data.eco} description={`Explore the moves you have played in this opening (${data.eco}) and choose a position to spar from.`} />
    <Button href={`/dashboard/games?${new URLSearchParams({ opening: data.eco, severity: "high" })}`}>Find a key position in this opening →</Button>
    <OpeningDrilldownClient nodes={data.nodes} initialNode={initialNode} />
  </div>;
}
