import { Suspense } from "react";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getDailyPuzzle } from "@/lib/puzzle/getDailyPuzzle";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import DailyPuzzle from "@/components/dashboard/DailyPuzzle";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";
import Callout from "@/components/ui/Callout";

export default function PracticeDailyPage({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  return <Suspense fallback={<DashboardPageFallback />}><DailyPageContent searchParams={searchParams} /></Suspense>;
}

async function DailyPageContent({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  const [query, userId] = await Promise.all([searchParams, auth().then((session) => getSessionUserId(session))]);
  if (!userId) return <p className="text-sm text-mute">Sign in to see your daily puzzle.</p>;
  const source = await resolveSourceFilter(query.source);
  const snapshot = await getDailyPuzzle(userId, source);
  return <div className="space-y-6 pb-12">
    <PageHeader eyebrow="Daily puzzle" title="A fresh position to explore" description="A moment from one of your games. Take your time, look for the idea, and try the move you believe in." />
    {!snapshot.trackingAvailable
      ? <Callout role="status" tone="primary" label="Daily puzzle">is getting a tune-up — you can still explore positions from your saved games in Play.</Callout>
      : snapshot.puzzle
        ? <DailyPuzzle key={`${snapshot.puzzle.gameId}:${snapshot.puzzle.ply}`} puzzle={snapshot.puzzle} />
        : !snapshot.hasFlaggedPositions
          ? <Card variant="dashed" className="px-5 py-7">
              <p className="text-base font-medium text-ink">No flagged positions yet.</p>
              <p className="mt-2 text-sm text-mute">Run a game review on desktop to create your first practice position. Your daily loop will be ready here afterward.</p>
              <Link href="/dashboard/games" className="mt-4 inline-flex text-sm text-gold-ink hover:text-ink">Open game review →</Link>
            </Card>
          : <Card variant="dashed" className="px-5 py-7">
              <p className="text-base font-medium text-ink">That&apos;s today&apos;s position explored.</p>
              <p className="mt-2 text-sm text-mute">Come back tomorrow, or keep going with a position from your games.</p>
              <Link href="/dashboard/practice" className="mt-4 inline-flex text-sm text-gold-ink hover:text-ink">Explore more positions →</Link>
            </Card>}
  </div>;
}
