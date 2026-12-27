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

export default function PracticeDailyPage({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  return <Suspense fallback={<DashboardPageFallback />}><DailyPageContent searchParams={searchParams} /></Suspense>;
}

async function DailyPageContent({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  const [query, userId] = await Promise.all([searchParams, auth().then((s) => getSessionUserId(s))]);
  if (!userId) return <p className="text-sm text-neutral-400">Sign in to see your daily puzzle.</p>;
  const source = await resolveSourceFilter(query.source);
  const snapshot = await getDailyPuzzle(userId, source);
  return <div className="space-y-6 pb-12">
    <PageHeader eyebrow="Daily puzzle" title="A fresh position to explore" description="A moment from one of your games. Take your time, look for the idea, and try the move you believe in." />
    {!snapshot.trackingAvailable ? <Card role="status" className="border-amber-300/20 bg-amber-300/[0.04] text-xs leading-5 text-amber-100/80">Daily Puzzle is getting a tune-up. You can still explore positions from your saved games in Play.</Card> : snapshot.puzzle ? <DailyPuzzle key={`${snapshot.puzzle.gameId}:${snapshot.puzzle.ply}`} puzzle={snapshot.puzzle} /> : <Card variant="dashed" className="px-5 py-7"><p className="text-base font-medium text-neutral-200">That&apos;s today&apos;s position explored.</p><p className="mt-2 text-sm text-neutral-500">Come back tomorrow for another, or keep going with a position from your games.</p><Link href="/dashboard/practice" className="mt-4 inline-flex text-sm text-amber-200 hover:text-white">Explore more positions →</Link></Card>}
  </div>;
}
