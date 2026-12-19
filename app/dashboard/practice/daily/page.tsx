import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getDailyPuzzle } from "@/lib/puzzle/getDailyPuzzle";
import DailyPuzzle from "@/components/dashboard/DailyPuzzle";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";

export default function PracticeDailyPage() {
  return <Suspense fallback={<DashboardPageFallback />}><DailyPageContent /></Suspense>;
}

async function DailyPageContent() {
  const userId = getSessionUserId(await auth());
  if (!userId) return <p className="text-sm text-neutral-400">Sign in to see your daily puzzle.</p>;
  const snapshot = await getDailyPuzzle(userId);
  return <div className="space-y-6 pb-12">
    <PageHeader eyebrow="Daily puzzle" title="From your own unresolved blunders" description="Revisit one of your saved flagged positions and choose a better continuation." />
    {!snapshot.trackingAvailable ? <Card role="status" className="border-amber-300/20 bg-amber-300/[0.04] text-xs leading-5 text-amber-100/80">Daily Puzzle is temporarily unavailable because the database is missing its practice-tracking tables. Apply the pending Prisma migrations to enable puzzle and resolution tracking.</Card> : snapshot.puzzle ? <DailyPuzzle key={`${snapshot.puzzle.gameId}:${snapshot.puzzle.ply}`} puzzle={snapshot.puzzle} /> : <Card variant="dashed" className="text-xs text-neutral-500">No unresolved flagged moves right now — nothing to drill.</Card>}
  </div>;
}
