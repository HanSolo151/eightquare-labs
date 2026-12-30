import Link from "next/link";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getOpeningsData } from "@/lib/openings/getOpeningsData";
import { getOpeningBreadth } from "@/lib/dashboard/getSignatureSignals";
import OpeningConstellation from "@/components/dashboard/OpeningConstellation";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Pill from "@/components/ui/Pill";
import Card from "@/components/ui/Card";
import TextLink from "@/components/ui/TextLink";

export default function PracticeOpeningsPage({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  return <Suspense fallback={<DashboardPageFallback />}><OpeningsPageContent searchParams={searchParams} /></Suspense>;
}

async function OpeningsPageContent({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  const [query, userId] = await Promise.all([searchParams, auth().then((s) => getSessionUserId(s))]);
  if (!userId) return <p className="text-sm text-mute">Sign in to see your openings.</p>;
  const source = await resolveSourceFilter(query.source);
  const [openings, breadth] = await Promise.all([
    getOpeningsData(userId, undefined, source),
    getOpeningBreadth(userId, source),
  ]);
  const strongest = openings.find((opening) => opening.badge === "safe");
  const topDanger = openings.find((opening) => opening.badge === "danger" && opening.gamesPlayed >= 3);

  return (
    <div className="space-y-6 pb-12">
      <PageHeader eyebrow="Play / openings" title="Explore your openings" description="See how your familiar openings have gone and choose one to revisit. These are snapshots from your saved games, not predictions." />
      {(breadth.distinctEcoCount > 0 || strongest || topDanger) && (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {breadth.distinctEcoCount > 0 && (
            <GlanceRow label="Repertoire" tone="mute">
              {breadth.distinctEcoCount} distinct openings across {breadth.gamesWithEco} games{breadth.gamesWithoutEco > 0 ? ` · ${breadth.gamesWithoutEco} without a recorded ECO` : ""}.
            </GlanceRow>
          )}
          {strongest && (
            <GlanceRow label="Treating you well" tone="positive">
              {strongest.name} · {Math.round(strongest.winRate * 100)}% wins across {strongest.gamesPlayed} games.
            </GlanceRow>
          )}
          {topDanger && (
            <GlanceRow label="Getting expensive" tone="negative">
              {topDanger.name} — flagged decisions in {Math.round(topDanger.flagDensity * 100)}% of your games,{" "}
              {Math.round(topDanger.lossRate * 100)}% losses, {topDanger.avgCpLoss.toFixed(1)} cp lost per move across{" "}
              {topDanger.gamesPlayed} games.{" "}
              {topDanger.eco && <TextLink href={`/dashboard/practice/openings/${encodeURIComponent(topDanger.eco)}`}>Review its positions →</TextLink>}
              {" · "}<TextLink href="/dashboard/practice/daily">Get a daily puzzle →</TextLink>
            </GlanceRow>
          )}
        </div>
      )}
      <OpeningConstellation openings={openings} />
      {openings.length === 0 ? (
        <Card variant="dashed" className="text-xs text-mute">Not enough games per opening yet (minimum 2) to rank anything.</Card>
      ) : (
        <Card as="div" variant="muted" className="divide-y divide-line px-4">
        <ol>
          {openings.map((opening) => (
            <li key={opening.eco ?? opening.name}>
              <div className="flex items-center gap-4 py-4">
                <Pill variant={opening.badge === "danger" ? "negative" : opening.badge === "shaky" ? "primary" : "info"}>{opening.badge}</Pill>
                <div className="min-w-0 flex-1">
                  {opening.eco ? <Link className="truncate text-sm text-ink hover:text-gold-ink" href={`/dashboard/practice/openings/${encodeURIComponent(opening.eco)}`}>{opening.name}</Link> : <p className="truncate text-sm text-ink">{opening.name}</p>}
                  <p className="mt-1 text-xs text-mute">{opening.eco ?? "ECO unavailable · drill-down unavailable"} · {opening.gamesPlayed} games · {Math.round(opening.winRate * 100)}% wins · {Math.round(opening.lossRate * 100)}% losses</p>
                </div>
                <div className="text-right text-xs text-mute">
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

const GLANCE_TONE = {
  mute: "text-mute",
  positive: "text-pos",
  negative: "text-neg",
} as const;

function GlanceRow({ label, tone, children }: { label: string; tone: keyof typeof GLANCE_TONE; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3">
      <span className={`w-32 shrink-0 text-[10px] font-medium uppercase tracking-[0.16em] ${GLANCE_TONE[tone]}`}>{label}</span>
      <p className="min-w-0 flex-1 text-xs leading-5 text-mute">{children}</p>
    </div>
  );
}
