import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getOpeningDrilldown } from "@/lib/openings/getOpeningDrilldown";
import { OpeningDrilldownClient } from "@/components/dashboard/OpeningDrilldownClient";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";

type OpeningDrilldownPageProps = { params: Promise<{ eco: string }> };

export default function PracticeOpeningDrilldownPage(props: OpeningDrilldownPageProps) {
  return <Suspense fallback={<DashboardPageFallback />}><OpeningDrilldownPageContent {...props} /></Suspense>;
}

async function OpeningDrilldownPageContent({ params }: OpeningDrilldownPageProps) {
  const [{ eco }, session] = await Promise.all([params, auth()]);
  const userId = getSessionUserId(session);
  if (!userId) notFound();
  if (!/^[A-E]\d{2}$/i.test(eco)) notFound();
  const data = await getOpeningDrilldown(userId, eco.toUpperCase());
  if (!data) notFound();
  const initialNode = data.dangerMove ?? data.nodes[0] ?? null;

  return <div className="space-y-6 pb-12">
    <Link href="/dashboard/practice/openings" className="inline-flex text-xs text-neutral-400 hover:text-white">← Back to openings</Link>
    <PageHeader eyebrow="Opening drill-down" title={data.openingName ?? data.eco} description={data.eco} />
    <Button href={`/dashboard/games?${new URLSearchParams({ opening: data.eco, severity: "high" })}`}>See high-severity games in this opening</Button>
    <OpeningDrilldownClient nodes={data.nodes} initialNode={initialNode} />
  </div>;
}
