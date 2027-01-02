"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import type { UserProfileCache } from "@/lib/profile-cache-types";
import type { DailyPuzzle as DailyPuzzleData } from "@/lib/puzzle/getDailyPuzzle";
import { loadProfile } from "@/lib/profile-cache";
import PageHeader from "@/components/ui/PageHeader";
import Pill from "@/components/ui/Pill";
import Card from "@/components/ui/Card";
import Callout from "@/components/ui/Callout";
import DailyPuzzle from "@/components/dashboard/DailyPuzzle";
import BlindSpotHeatmap, { gamesHref } from "@/components/dashboard/BlindSpotHeatmap";
import PrepTimeline from "@/components/dashboard/PrepTimeline";
import SignatureGameEmbed from "@/components/dashboard/SignatureGameEmbed";
import AutopsyHero, { type AutopsyHeroData } from "@/components/dashboard/AutopsyHero";
import WhatChangedCard from "@/components/dashboard/WhatChangedCard";
import type { WhatChanged } from "@/lib/dashboard/getSignatureSignals";
import type { JourneyEvent } from "@/lib/dashboard/getJourneyEvents";

interface HomeSummary {
  resolvedKeys: string[];
  weeklyResolvedCount: number;
  streakDays: number;
  todayResolvedCount: number;
  totalGames: number;
  evaluatedGames: number;
  pendingEvaluationJobs: number;
  recentGames: Array<{
    gameId: string;
    opponentUsername: string;
    result: string;
    openingName: string | null;
    playedAt: number | null;
  }>;
  dailyPuzzle: DailyPuzzleData | null;
  dailyTrackingAvailable: boolean;
  hasFlaggedPositions: boolean;
  autopsyHero: AutopsyHeroData | null;
  whatChanged: WhatChanged | null;
  journeyEvents: JourneyEvent[];
}

const severityMeta: Record<string, { dot: string; label: string; badge: string }> = {
  high: { dot: "bg-flag", label: "High", badge: "bg-flag-wash text-flag border-flag/25" },
  medium: { dot: "bg-warn", label: "Med", badge: "bg-warn-wash text-warn border-warn/25" },
  low: { dot: "bg-steel", label: "Low", badge: "bg-steel-wash text-steel border-steel/25" },
};

const resultMeta: Record<string, { label: string; cls: string }> = {
  win: { label: "W", cls: "border-baize/30 bg-baize-wash text-baize" },
  loss: { label: "L", cls: "border-flag/30 bg-flag-wash text-flag" },
  draw: { label: "D", cls: "border-line-strong/40 bg-well text-ink-2" },
};

function subscribeToNothing() {
  return () => {};
}

let cachedTodayLabel: string | null = null;
function getTodayLabel(): string {
  if (!cachedTodayLabel) {
    cachedTodayLabel = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  }
  return cachedTodayLabel;
}

export default function HomeScreen({ userId }: { userId: string }) {
  const [profile, setProfile] = useState<UserProfileCache | null>(null);
  const [summary, setSummary] = useState<HomeSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const todayLabel = useSyncExternalStore(subscribeToNothing, getTodayLabel, () => null);

  useEffect(() => {
    let active = true;
    const handleProfileRefresh = (event: Event) => {
      const detail = (event as CustomEvent<{ newGamesCount: number }>).detail;
      if (typeof detail?.newGamesCount === "number") {
        setProfile((current) => current ? { ...current, pendingNewGamesCount: detail.newGamesCount } : current);
      }
    };
    window.addEventListener("eightsquare:profile-cache-refreshed", handleProfileRefresh);
    void loadProfile(userId).then((value) => {
      if (active) setProfile(value);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
    });
    void fetch("/api/profile-cache/home", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error(`Could not load Home data (${response.status}).`);
      return await response.json() as HomeSummary;
    }).then((value) => {
      if (active) setSummary(value);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
    });
    return () => {
      active = false;
      window.removeEventListener("eightsquare:profile-cache-refreshed", handleProfileRefresh);
    };
  }, [userId]);

  const unresolvedFlags = useMemo(() => {
    if (!profile || !summary) return [];
    const resolved = new Set(summary.resolvedKeys);
    const severityRank = { high: 3, medium: 2, low: 1 } as const;
    return profile.flaggedMoments.filter((flag) => !resolved.has(`${flag.internalGameId}:${flag.ply}`))
      .sort((a, b) => severityRank[b.severity] - severityRank[a.severity] || (b.cpLoss ?? -1) - (a.cpLoss ?? -1));
  }, [profile, summary]);

  const queue = unresolvedFlags.slice(0, 5);
  const weekTotal = 7;
  const weekDone = Math.min(summary?.weeklyResolvedCount ?? 0, weekTotal);
  const streak = summary?.streakDays ?? 0;
  const nemesisView = profile?.nemesisSquare
    ? profile.heatmapData.squares.blunderDensity.find((square) => square.square === profile.nemesisSquare) ?? null
    : null;
  const nemesisHref = nemesisView ? gamesHref(nemesisView) : null;

  const nextAction = useMemo(() => {
    if (!summary) return null;
    if (summary.dailyTrackingAvailable !== false && summary.dailyPuzzle) {
      return { href: "/dashboard/practice/daily", label: "Today's position is live" };
    }
    const nextFlag = queue[0];
    if (nextFlag) {
      return {
        href: `/dashboard/games/${encodeURIComponent(nextFlag.internalGameId)}?ply=${nextFlag.ply}`,
        label: `Review move ${nextFlag.moveNumber} · ${nextFlag.san}`,
      };
    }
    return summary.totalGames > 0
      ? { href: "/dashboard/practice", label: "Pick a practice thread" }
      : { href: "/dashboard/games", label: "Sync your games to begin" };
  }, [summary, queue]);

  return <motion.main initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="mx-auto max-w-6xl space-y-8 pb-12 xl:max-w-[84rem]">
    <PageHeader
      eyebrow={todayLabel ?? "Today"}
      title="Make your next move"
      description="Your daily decision point, the moments worth another look, and where your archive leans."
      aside={profile && profile.pendingNewGamesCount > 0
        ? <Pill role="status" variant="primary"><Link href="/dashboard/games#game-sync">{profile.pendingNewGamesCount} new games to sync →</Link></Pill>
        : streak > 0 ? <Pill variant="positive">{streak}-day streak</Pill> : undefined}
    />
    {error && <p role="alert" className="rounded-lg border border-flag/30 bg-flag-wash px-4 py-2.5 text-xs font-medium text-flag">{error}</p>}

    {summary && <section aria-label="Post-game autopsy" className="space-y-3">
      <AutopsyHero data={summary.autopsyHero} />
      <WhatChangedCard data={summary.whatChanged} />
    </section>}

    {summary && <section aria-label="Today at a glance" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Daily streak"
        value={String(streak)}
        unit={streak === 1 ? "day" : "days"}
        tone="baize"
        foot={(summary.todayResolvedCount ?? 0) > 0 ? "Today's rep is logged" : "Play one position today"}
      />
      <Card variant="default" className="flex flex-col justify-between p-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-3">This week</p>
          <span className="notation text-xs font-semibold text-ink-2">{weekDone} / {weekTotal}</span>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1.5" role="progressbar" aria-label="Positions resolved this week" aria-valuemin={0} aria-valuemax={weekTotal} aria-valuenow={weekDone}>
          {Array.from({ length: weekTotal }, (_, i) => (
            <span
              key={i}
              className={`h-2.5 rounded-sm transition-colors ${i < weekDone ? "bg-baize" : "bg-well border border-line"}`}
            />
          ))}
        </div>
        <p className="mt-2.5 text-[11px] text-ink-3">{summary.weeklyResolvedCount} positions reviewed this week</p>
      </Card>
      <StatCard
        label="To review"
        value={String(unresolvedFlags.length)}
        unit={unresolvedFlags.length === 1 ? "moment" : "moments"}
        tone={unresolvedFlags.length > 0 ? "flag" : "neutral"}
        foot={unresolvedFlags.length > 0 ? "Flagged decisions in queue" : "All caught up"}
      />
      <StatCard
        label="Archive analyzed"
        value={`${summary.evaluatedGames}`}
        unit={`/ ${summary.totalGames}`}
        tone="steel"
        foot={profile?.nemesisSquare ? <>Nemesis square <span className="notation font-semibold text-ink">{profile.nemesisSquare}</span></> : "Building square map"}
      />
    </section>}

    <div className="grid items-start gap-6 xl:grid-cols-2 xl:gap-8">
      <div className="min-w-0 space-y-6">
      <section aria-labelledby="today-daily">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="today-daily" className="text-base font-semibold tracking-tight text-ink">Daily position</h2>
          <Link href="/dashboard/practice/daily" className="text-xs font-medium text-baize hover:text-baize-hover">Puzzle archive →</Link>
        </div>
        {!summary ? <Card variant="muted" className="p-8 text-center text-sm text-ink-3">Loading today&apos;s position…</Card>
          : summary.dailyTrackingAvailable === false
            ? <Callout role="status" tone="primary" label="Daily puzzle">is getting a tune-up — positions from your saved games are still in Practice.</Callout>
            : summary.dailyPuzzle
              ? <DailyPuzzle key={`${summary.dailyPuzzle.gameId}:${summary.dailyPuzzle.ply}`} puzzle={summary.dailyPuzzle} />
              : !summary.hasFlaggedPositions
                ? <Card variant="dashed" className="px-6 py-10 text-center">
                    <p className="text-base font-semibold text-ink">No flagged positions yet.</p>
                    <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">Run a game review on desktop to create your first practice position. Your daily loop will be ready here afterward.</p>
                  </Card>
                : <Card variant="dashed" className="px-6 py-10 text-center">
                  <p className="text-base font-semibold text-ink">That&apos;s today&apos;s position explored.</p>
                  <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">Come back tomorrow for another, or replay a flagged moment from the queue.</p>
                </Card>}
      </section>

      <section aria-labelledby="today-queue">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="today-queue" className="text-base font-semibold tracking-tight text-ink">Worth another look</h2>
          {unresolvedFlags.length > 0 && <Link href="/dashboard/games" className="text-xs font-medium text-baize hover:text-baize-hover">All flagged ({unresolvedFlags.length}) →</Link>}
        </div>
        {queue.length > 0 ? <Card variant="default" className="divide-y divide-line overflow-hidden p-0">
          {queue.map((flag) => {
            const sev = severityMeta[flag.severity] ?? severityMeta.low;
            return <Link key={`${flag.internalGameId}:${flag.ply}`} href={`/dashboard/games/${encodeURIComponent(flag.internalGameId)}?ply=${flag.ply}`}
              className="group flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-well/55">
              <span className={`inline-flex w-11 shrink-0 justify-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${sev.badge}`}>
                {sev.label}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">
                  <span className="notation font-semibold">{flag.moveNumber}. {flag.san}</span>
                  <span className="ml-2 font-normal text-ink-3">vs {flag.opponentUsername}</span>
                </span>
                <span className="mt-0.5 block text-xs text-ink-3">
                  {flag.cpLoss !== null ? <><span className="notation font-medium text-flag">−{(flag.cpLoss / 100).toFixed(1)}</span> pawns</> : "Forced mate swing"}
                  <span className="mx-1.5 opacity-50">·</span>
                  <span className="capitalize">{flag.gamePhase}</span>
                </span>
              </span>
              <span className="shrink-0 text-xs font-medium text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-baize">Review →</span>
            </Link>;
          })}
        </Card> : summary && (summary.pendingEvaluationJobs > 0 || summary.evaluatedGames < summary.totalGames || summary.totalGames === 0)
          ? <Card variant="muted" className="p-5 text-sm text-ink-3"><span className="font-medium text-ink">Sync pending.</span> Your latest games and loss analysis will appear here when they&apos;re ready.</Card>
          : <Card variant="muted" className="p-5 text-sm text-ink-3">Nothing flagged yet — your analyzed games have no review moments.</Card>}
      </section>
      </div>

      <div className="min-w-0 space-y-6">
        <section aria-labelledby="today-recent">
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <h2 id="today-recent" className="text-base font-semibold tracking-tight text-ink">Recent games</h2>
            <Link href="/dashboard/games?view=all" className="text-xs font-medium text-baize hover:text-baize-hover">Library →</Link>
          </div>
          {summary?.recentGames.length ? <Card variant="default" className="divide-y divide-line overflow-hidden p-0">
            {summary.recentGames.map((game) => {
              const res = resultMeta[game.result] ?? resultMeta.draw;
              return <Link key={game.gameId} href={`/dashboard/games/${encodeURIComponent(game.gameId)}`} className="group flex items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-well/55">
                <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold ${res.cls}`}>
                  {res.label}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">vs {game.opponentUsername}</span>
                  <span className="block truncate text-xs text-ink-3">{game.openingName ?? "Opening unavailable"}</span>
                </span>
                <span className="shrink-0 text-xs text-ink-3 group-hover:text-baize">→</span>
              </Link>;
            })}
          </Card> : <Card variant="muted" className="p-5 text-sm text-ink-3">{summary ? "No games are saved yet." : "Recent games will appear here."}</Card>}
        </section>

        {summary && <PrepTimeline events={summary.journeyEvents ?? []} next={nextAction} />}
      </div>
    </div>

    {profile && <section aria-labelledby="today-heatmap">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 id="today-heatmap" className="text-base font-semibold tracking-tight text-ink">
            {profile.nemesisSquare
              ? <>Where your games go wrong — nemesis square {nemesisHref
                  ? <Link href={nemesisHref} className="notation text-flag underline-offset-2 hover:underline">{profile.nemesisSquare}</Link>
                  : <span className="notation text-flag">{profile.nemesisSquare}</span>}</>
              : "Where your games go wrong"}
          </h2>
          <p className="mt-0.5 text-xs text-ink-3">Concentration of flagged decisions across the 64 squares.</p>
        </div>
        <Link href="/dashboard/signature/patterns" className="text-xs font-medium text-baize hover:text-baize-hover">Open full patterns →</Link>
      </div>
      <Card variant="default" className="p-4 sm:p-6">
        <BlindSpotHeatmap data={profile.heatmapData} showThemeControls={false} />
      </Card>
    </section>}

    <section aria-label="Signature game" className="flex justify-center sm:justify-end">
      <SignatureGameEmbed />
    </section>
  </motion.main>;
}

function StatCard({
  label,
  value,
  unit,
  foot,
  tone,
}: {
  label: string;
  value: string;
  unit: string;
  foot: ReactNode;
  tone: "baize" | "flag" | "steel" | "neutral";
}) {
  const accent = {
    baize: "border-l-baize",
    flag: "border-l-flag",
    steel: "border-l-steel",
    neutral: "border-l-line-strong",
  }[tone];
  return <Card variant="default" className={`border-l-[3px] p-4 ${accent}`}>
    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-3">{label}</p>
    <p className="mt-1.5 flex items-baseline gap-1.5">
      <span className="notation text-3xl font-semibold leading-none tracking-tight text-ink">{value}</span>
      <span className="text-xs text-ink-3">{unit}</span>
    </p>
    <p className="mt-2 text-[11px] text-ink-3">{foot}</p>
  </Card>;
}
