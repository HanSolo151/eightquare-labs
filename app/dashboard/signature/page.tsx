import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getDashboardData } from "@/lib/dashboard/getDashboardData";
import { getAntiSignature, getPersonalRecords, getWhatChanged } from "@/lib/dashboard/getSignatureSignals";
import { getPatternsData } from "@/lib/patterns/getPatternsData";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";
import SignatureShareCard from "@/components/dashboard/SignatureShareCard";
import AntiSignatureCard from "@/components/dashboard/AntiSignatureCard";
import WhatChangedCard from "@/components/dashboard/WhatChangedCard";
import GnarlyMoment from "@/components/dashboard/GnarlyMoment";
import Eyebrow from "@/components/ui/Eyebrow";

const phases = ["opening", "middlegame", "endgame"] as const;

const explorations = [
  { href: "/dashboard/signature/patterns", title: "Patterns", detail: "Notice recurring positions and discover what to practice next." },
  { href: "/dashboard/signature/records", title: "Personal records", detail: "Keep track of the milestones and moments you are proud of." },
  { href: "/dashboard/signature/rivalries", title: "Rivalries", detail: "Look back at the opponents who keep making you think." },
  { href: "/dashboard/signature/style-match", title: "Style Match", detail: "Explore which historic players share patterns with your games." },
  { href: "/dashboard/practice/openings", title: "Opening paths", detail: "See the openings you return to and choose one to explore." },
  { href: "/dashboard/signature/trends", title: "Game trends", detail: "Follow how your decisions and pace change over time." },
] as const;

export default function SignaturePage({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  return <Suspense fallback={<DashboardPageFallback />}><ProgressPageContent searchParams={searchParams} /></Suspense>;
}

async function ProgressPageContent({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  const [query, userId] = await Promise.all([searchParams, auth().then((session) => getSessionUserId(session))]);
  if (!userId) return <p className="text-sm text-mute">Sign in to explore your progress.</p>;
  const source = await resolveSourceFilter(query.source);
  const [data, patterns, records, antiSignature, whatChanged] = await Promise.all([
    getDashboardData(userId, source),
    getPatternsData(userId, source),
    getPersonalRecords(userId, source),
    getAntiSignature(userId, source),
    getWhatChanged(userId, source),
  ]);

  if (!data || !patterns || !records) {
    return <p className="text-sm text-mute">Your progress is still getting ready. Refresh in a moment.</p>;
  }
  const milestoneCount = [records.biggestComeback, records.longestWin, records.bestWinVsHigherRated, records.mostAccurateGame, records.fastestMate].filter(Boolean).length;

  return <div className="space-y-7 pb-12">
    <PageHeader
      eyebrow="Progress"
      title="Your chess, in motion"
      description="A growing picture of the ideas, habits, and moments in your games. Every number is a starting point for curiosity, not a grade."
      aside={<SignatureShareCard username={data.username} games={data.totalGames} evaluatedGames={data.evaluatedGames} patternCount={data.weaknessSummary.patternCount} topOpenings={(data.playerProfile?.mostCommonOpenings ?? []).slice(0, 3)} tempo={phases.map((phase) => ({ phase, seconds: data.playerProfile?.avgMoveTimeSecByPhase[phase] ?? null }))} />}
    />

    <section aria-label="Progress snapshot" className="grid gap-3 sm:grid-cols-3">
      <Snapshot label="Games explored" value={`${data.evaluatedGames} / ${data.totalGames}`} detail="Games with saved analysis" />
      <Snapshot label="Patterns found" value={String(data.weaknessSummary.patternCount)} detail="Recurring ideas in your games" />
      <Snapshot label="Milestones" value={String(milestoneCount)} detail="Standout moments from your games" />
    </section>

    {patterns.weaknessPatterns[0] && <Card variant="muted" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <Eyebrow>A thought from your games</Eyebrow>
        <p className="mt-2 text-sm leading-6 text-ink">{patterns.weaknessPatterns[0].description}</p>
      </div>
      <Link href="/dashboard/signature/patterns" className="shrink-0 text-sm text-gold-ink hover:text-ink">Explore patterns <span aria-hidden="true">→</span></Link>
    </Card>}

    <AntiSignatureCard data={antiSignature} />
    <WhatChangedCard data={whatChanged} />

    <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <Eyebrow>A moment worth replaying</Eyebrow>
        <p className="mt-2 text-sm leading-6 text-mute">Pull a random flagged decision from your archive — board, eval swing, and who your style sits closest to — with a link you can share anywhere.</p>
      </div>
      <GnarlyMoment />
    </Card>

    <section>
      <div className="mb-3">
        <h2 className="text-lg font-medium text-ink">Choose what to explore</h2>
        <p className="mt-1 text-sm text-mute">Take one thread at a time. There is no score to complete.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {explorations.map((item, index) => <Link key={item.href} href={item.href} className="group rounded-2xl border border-line bg-card p-5 transition-colors hover:border-line-strong hover:bg-panel focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
          <span className="font-mono text-[10px] text-mute">0{index + 1}</span>
          <h3 className="mt-3 text-base font-medium text-ink">{item.title}</h3>
          <p className="mt-2 min-h-12 text-sm leading-6 text-mute">{item.detail}</p>
          <span className="mt-4 inline-block text-xs text-gold-ink transition-transform group-hover:translate-x-1">Take a look →</span>
        </Link>)}
      </div>
    </section>
  </div>;
}

function Snapshot({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <Card variant="muted" className="p-4 sm:p-5">
    <Eyebrow>{label}</Eyebrow>
    <p className="mt-2 font-mono text-3xl font-medium tabular-nums tracking-tight text-ink">{value}</p>
    <p className="mt-1 text-xs text-mute">{detail}</p>
  </Card>;
}
