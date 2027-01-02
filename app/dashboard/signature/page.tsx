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
import { prisma } from "@/lib/prisma";

const phases = ["opening", "middlegame", "endgame"] as const;

const explorations = [
  { href: "/dashboard/signature/render", tag: "Centerpiece", title: "Signature game", detail: "Your most dramatic game, rendered in 3D at the speed you actually played it." },
  { href: "/dashboard/signature/patterns", tag: "Diagnostics", title: "Patterns", detail: "Board heatmap, recurring blind spots, and phase tendencies." },
  { href: "/dashboard/signature/timeline", tag: "History", title: "Timeline", detail: "Dated milestones from your games, records, and practice." },
  { href: "/dashboard/signature/trends", tag: "Form", title: "Game trends", detail: "How your accuracy, pace, and style vector shift over time." },
  { href: "/dashboard/signature/style-match", tag: "Similarity", title: "Style Match", detail: "Historic players whose patterns sit closest to yours." },
  { href: "/dashboard/signature/rivalries", tag: "Matchups", title: "Rivalries", detail: "Head-to-head arcs against the opponents you face most." },
  { href: "/dashboard/signature/records", tag: "Highlights", title: "Personal records", detail: "Biggest comebacks, best wins, and standout moments." },
  { href: "/dashboard/practice/openings", tag: "Repertoire", title: "Opening paths", detail: "The openings you return to and lines to sharpen." },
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
  const plan = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true } });
  const whatChangedLocked = plan?.plan !== "pro" && whatChanged?.state !== "cold_start";

  if (!data || !patterns || !records) {
    return <p className="text-sm text-mute">Your progress is still getting ready. Refresh in a moment.</p>;
  }
  const milestoneCount = [records.biggestComeback, records.longestWin, records.bestWinVsHigherRated, records.mostAccurateGame, records.fastestMate].filter(Boolean).length;
  const topOpening = data.playerProfile?.mostCommonOpenings?.[0] ?? null;
  const hasSignals = Boolean(antiSignature?.topPhase || whatChanged || patterns.weaknessPatterns[0]);

  return <div className="space-y-8 pb-12">
    <PageHeader
      eyebrow="Progress"
      title="Your chess, in motion"
      description="Long-term patterns, milestones, and identity across your archive. Pick a thread below to dig deeper."
      aside={
        <div className="flex flex-wrap items-center gap-2">
          <GnarlyMoment />
          <SignatureShareCard
            username={data.username}
            games={data.totalGames}
            evaluatedGames={data.evaluatedGames}
            patternCount={data.weaknessSummary.patternCount}
            topOpenings={(data.playerProfile?.mostCommonOpenings ?? []).slice(0, 3)}
            tempo={phases.map((phase) => ({ phase, seconds: data.playerProfile?.avgMoveTimeSecByPhase[phase] ?? null }))}
          />
        </div>
      }
    />

    <section aria-label="Progress highlights" className="grid gap-3 sm:grid-cols-3">
      <Link href="/dashboard/signature/patterns" className="group block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-baize rounded-xl">
        <Snapshot label="Patterns found" value={String(data.weaknessSummary.patternCount)} detail="Recurring habits to explore →" accent="border-l-flag" />
      </Link>
      <Link href="/dashboard/signature/records" className="group block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-baize rounded-xl">
        <Snapshot label="Milestones" value={`${milestoneCount} / 5`} detail="Personal records unlocked →" accent="border-l-baize" />
      </Link>
      <Link href="/dashboard/practice/openings" className="group block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-baize rounded-xl">
        <Snapshot
          label="Signature opening"
          value={topOpening ? topOpening.name : "—"}
          detail={topOpening ? `Played ${topOpening.count} ${topOpening.count === 1 ? "time" : "times"} →` : "Sync more games to see →"}
          accent="border-l-steel"
          compactValue={Boolean(topOpening)}
        />
      </Link>
    </section>

    {hasSignals && (
      <section aria-label="What stands out">
        <h2 className="mb-3 text-base font-semibold tracking-tight text-ink">What stands out</h2>
        <div className="grid gap-3 lg:grid-cols-2">
          <AntiSignatureCard data={antiSignature} />
          <WhatChangedCard data={whatChangedLocked ? null : whatChanged} locked={whatChangedLocked} />
          {patterns.weaknessPatterns[0] && (
            <Card variant="default" className={`flex flex-col justify-between gap-3 border-l-[3px] border-l-flag p-5 ${antiSignature?.topPhase && whatChanged ? "lg:col-span-2 sm:flex-row sm:items-center" : ""}`}>
              <div className="min-w-0">
                <Eyebrow tone="negative">Top recurring pattern</Eyebrow>
                <p className="mt-2 text-sm leading-6 text-ink">{patterns.weaknessPatterns[0].description}</p>
              </div>
              <Link href="/dashboard/signature/patterns" className="shrink-0 text-xs font-semibold text-baize hover:text-baize-hover">Open patterns →</Link>
            </Card>
          )}
        </div>
      </section>
    )}

    <section aria-labelledby="progress-sections">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="progress-sections" className="text-base font-semibold tracking-tight text-ink">Deep dives</h2>
        <p className="text-xs text-ink-3">{explorations.length} views</p>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {explorations.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="group flex items-start justify-between gap-4 rounded-xl border border-line bg-sheet px-4 py-4 transition-all hover:border-baize/45 hover:bg-baize-felt/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-baize"
          >
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-baize">{item.tag}</p>
              <h3 className="mt-1 text-sm font-semibold text-ink">{item.title}</h3>
              <p className="mt-1 text-xs leading-5 text-ink-3">{item.detail}</p>
            </div>
            <span aria-hidden="true" className="mt-1 shrink-0 text-sm text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-baize">→</span>
          </Link>
        ))}
      </div>
    </section>
  </div>;
}

function Snapshot({
  label,
  value,
  detail,
  accent,
  compactValue = false,
}: {
  label: string;
  value: string;
  detail: string;
  accent: string;
  compactValue?: boolean;
}) {
  return <Card variant="default" className={`h-full border-l-[3px] p-4 transition-colors group-hover:border-baize/40 sm:p-5 ${accent}`}>
    <Eyebrow>{label}</Eyebrow>
    <p className={`mt-2 font-semibold text-ink ${compactValue ? "truncate text-lg leading-7 tracking-tight" : "notation text-3xl leading-none tracking-tight"}`}>{value}</p>
    <p className="mt-1.5 text-xs text-ink-3 group-hover:text-baize">{detail}</p>
  </Card>;
}
