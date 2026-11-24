import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getOpeningsData } from "@/lib/openings/getOpeningsData";
import { getOpeningBreadth } from "@/lib/dashboard/getSignatureSignals";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Pill from "@/components/ui/Pill";
import Card from "@/components/ui/Card";

export default function PracticeOpeningsPage() {
  return <Suspense fallback={<DashboardPageFallback />}><OpeningsPageContent /></Suspense>;
}

async function OpeningsPageContent() {
  const userId = getSessionUserId(await auth());
  if (!userId) return <p className="text-sm text-neutral-400">Sign in to see your openings.</p>;
  const [openings, breadth] = await Promise.all([
    getOpeningsData(userId),
    getOpeningBreadth(userId),
  ]);
  const strongest = openings.find((opening) => opening.badge === "safe");

  return (
    <div className="space-y-6 pb-12">
      <PageHeader eyebrow="Opening repertoire" title="Opening Danger Score" description="A relative ranking within your openings, combining cp loss per move, loss rate, and flagged move density. It is descriptive, not a prediction." />
      {breadth.distinctEcoCount > 0 && <Card className="p-3 text-xs text-neutral-500">{breadth.distinctEcoCount} distinct openings across {breadth.gamesWithEco} games{breadth.gamesWithoutEco > 0 ? ` · ${breadth.gamesWithoutEco} without a recorded ECO` : ""}.</Card>}
      {strongest && <Card className="border-l-2 border-l-sky-300/40 p-4 text-xs text-neutral-400"><span className="text-sky-200">Strongest relative result:</span> {strongest.name} · {Math.round(strongest.winRate * 100)}% wins across {strongest.gamesPlayed} games.</Card>}
      {openings.length === 0 ? (
        <Card variant="dashed" className="text-xs text-neutral-500">Not enough games per opening yet (minimum 2) to rank anything.</Card>
      ) : (
        <Card as="div" variant="muted" className="divide-y divide-white/10 px-4">
        <ol>
          {openings.map((opening) => (
            <li key={opening.eco ?? opening.name}>
              <div className="flex items-center gap-4 py-4">
                <Pill variant={opening.badge === "danger" ? "negative" : opening.badge === "shaky" ? "primary" : "info"}>{opening.badge}</Pill>
                <div className="min-w-0 flex-1">
                  {opening.eco ? <Link className="truncate text-sm text-neutral-100 hover:text-emerald-200" href={`/dashboard/practice/openings/${encodeURIComponent(opening.eco)}`}>{opening.name}</Link> : <p className="truncate text-sm text-neutral-100">{opening.name}</p>}
                  <p className="mt-1 text-xs text-neutral-500">{opening.eco ?? "ECO unavailable · drill-down unavailable"} · {opening.gamesPlayed} games · {Math.round(opening.winRate * 100)}% wins · {Math.round(opening.lossRate * 100)}% losses</p>
                </div>
                <div className="text-right text-xs text-neutral-400">
                  <p>{opening.avgCpLoss.toFixed(1)} cp loss / move</p>
                  <p className="mt-1">{Math.round(opening.lossRate * 100)}% loss · {opening.flagCount} flagged plies</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
        </Card>
      )}
    </div>
  );
}
