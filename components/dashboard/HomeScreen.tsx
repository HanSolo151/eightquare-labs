"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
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

interface HomeSummary {
  resolvedKeys: string[];
  weeklyResolvedCount: number;
  streakDays: number;
  todayResolvedCount: number;
  totalGames: number;
  evaluatedGames: number;
  recentGames: Array<{
    gameId: string;
    opponentUsername: string;
    result: string;
    openingName: string | null;
    playedAt: number | null;
  }>;
  dailyPuzzle: DailyPuzzleData | null;
  dailyTrackingAvailable: boolean;
}

const severityDot: Record<string, string> = {
  high: "bg-neg",
  medium: "bg-gold",
  low: "bg-info",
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

  return <motion.main initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="mx-auto max-w-6xl pb-12">
    <PageHeader
      eyebrow={todayLabel ?? "Today"}
      title="Make your next move"
      aside={profile && profile.pendingNewGamesCount > 0
        ? <Pill role="status" variant="primary"><Link href="/dashboard/games#game-sync">{profile.pendingNewGamesCount} new games</Link></Pill>
        : streak > 0 ? <Pill variant="primary">{streak}-day streak</Pill> : undefined}
    />
    {error && <p role="alert" className="mt-3 text-xs text-gold-ink">{error}</p>}

    {summary && <section aria-label="Today at a glance" className="mt-6 flex flex-wrap items-baseline gap-x-10 gap-y-3 border-y border-line py-5">
      <Stat value={streak} label="day streak" />
      <Stat value={summary.weeklyResolvedCount} label="positions this week" />
      <Stat value={unresolvedFlags.length} label={unresolvedFlags.length === 1 ? "moment to review" : "moments to review"} />
      {(summary.todayResolvedCount ?? 0) > 0 && <span className="text-xs text-pos/80">Today&apos;s rep is done</span>}
    </section>}

    <div className="mt-8 grid items-start gap-10 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:gap-14">
    <div className="min-w-0 space-y-10">
    <section aria-labelledby="today-daily">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="today-daily" className="text-lg font-medium text-ink">Daily position</h2>
        <Link href="/dashboard/practice/daily" className="text-xs text-mute hover:text-ink">Puzzle archive →</Link>
      </div>
      {!summary ? <Card variant="muted" className="p-6 text-sm text-mute">Loading today&apos;s position…</Card>
        : summary.dailyTrackingAvailable === false
          ? <Callout role="status" tone="primary" label="Daily puzzle">is getting a tune-up — positions from your saved games are still in Play.</Callout>
          : summary.dailyPuzzle
            ? <DailyPuzzle key={`${summary.dailyPuzzle.gameId}:${summary.dailyPuzzle.ply}`} puzzle={summary.dailyPuzzle} />
            : <Card variant="dashed" className="px-5 py-7">
                <p className="text-base font-medium text-ink">That&apos;s today&apos;s position explored.</p>
                <p className="mt-2 text-sm text-mute">Come back tomorrow for another, or keep going with a moment from your games below.</p>
              </Card>}
    </section>

    <section aria-labelledby="today-queue">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="today-queue" className="text-lg font-medium text-ink">Worth another look</h2>
        {unresolvedFlags.length > 0 && <Link href="/dashboard/games" className="text-xs text-mute hover:text-ink">All flagged games →</Link>}
      </div>
      {queue.length > 0 ? <Card variant="muted" className="divide-y divide-line px-4 sm:px-5">
        {queue.map((flag) => <Link key={`${flag.internalGameId}:${flag.ply}`} href={`/dashboard/games/${encodeURIComponent(flag.internalGameId)}?ply=${flag.ply}`}
          className="group flex items-center gap-4 py-3.5">
          <span className={`size-2 shrink-0 rounded-full ${severityDot[flag.severity] ?? "bg-faint"}`} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-ink">Move {flag.moveNumber} · {flag.san} <span className="text-mute">vs {flag.opponentUsername}</span></span>
            <span className="mt-0.5 block text-xs text-mute">
              {flag.cpLoss !== null ? `Lost ${(flag.cpLoss / 100).toFixed(1)} pawns` : "Gave up a forced mate"} · {flag.gamePhase}
            </span>
          </span>
          <span className="shrink-0 text-xs text-mute transition-colors group-hover:text-ink">Review →</span>
        </Link>)}
      </Card> : summary && summary.totalGames > 0
        ? <Card variant="muted" className="p-5 text-sm text-mute">Nothing flagged yet — either your games are clean or analysis is still running.</Card>
        : <Card variant="muted" className="p-5 text-sm text-mute">Your games will fill this page in as they&apos;re analyzed.</Card>}
    </section>

    {profile && <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium text-ink">
            {profile.nemesisSquare
              ? <>Your nemesis square is {nemesisHref
                  ? <Link href={nemesisHref} className="font-mono text-gold-ink underline-offset-2 hover:underline">{profile.nemesisSquare}</Link>
                  : <span className="font-mono text-gold-ink">{profile.nemesisSquare}</span>}</>
              : "Where your games go wrong"}
          </h2>
        </div>
        <Link href="/dashboard/signature/patterns" className="text-xs text-mute hover:text-ink">All patterns →</Link>
      </div>
      <BlindSpotHeatmap data={profile.heatmapData} />
    </section>}
    </div>

    <div className="min-w-0 space-y-10">
    {summary && <section aria-label="Weekly practice" className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <p className="w-32 shrink-0 text-[10px] font-medium uppercase tracking-[0.2em] text-mute">This week</p>
      <div className="h-1.5 min-w-40 flex-1 overflow-hidden rounded-full bg-panel" role="progressbar" aria-label="Positions resolved this week" aria-valuemin={0} aria-valuemax={weekTotal} aria-valuenow={weekDone}>
        <div className="h-full rounded-full bg-gold/80 transition-[width]" style={{ width: `${(weekDone / weekTotal) * 100}%` }} />
      </div>
      <p className="font-mono text-xs tabular-nums text-mute">{weekDone} / {weekTotal} positions</p>
    </section>}

    <section>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-medium text-ink">Recent games</h2>
        <Link href="/dashboard/games?view=all" className="text-xs text-mute hover:text-ink">All games →</Link>
      </div>
      {summary?.recentGames.length ? <ul className="divide-y divide-line">
        {summary.recentGames.map((game) => <li key={game.gameId}>
          <Link href={`/dashboard/games/${encodeURIComponent(game.gameId)}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm hover:text-ink">
            <span className="text-ink">vs {game.opponentUsername}<span className="ml-3 text-xs capitalize text-mute">{game.result}</span></span>
            <span className="text-xs text-mute">{game.openingName ?? "Opening unavailable"}</span>
          </Link>
        </li>)}
      </ul> : <p className="py-4 text-sm text-mute">{summary ? "No games are saved yet." : "Recent games will appear here."}</p>}
    </section>

    {summary && <Card variant="muted" className="p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-medium text-ink">Progress</h2>
        <Link href="/dashboard/signature" className="text-xs text-mute hover:text-ink">Open →</Link>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <div>
          <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-mute">Analyzed</dt>
          <dd className="mt-1 font-mono text-lg tabular-nums text-ink">{summary.evaluatedGames}<span className="text-mute">/{summary.totalGames}</span></dd>
        </div>
        <div>
          <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-mute">Flagged</dt>
          <dd className="mt-1 font-mono text-lg tabular-nums text-ink">{unresolvedFlags.length}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-mute">This week</dt>
          <dd className="mt-1 font-mono text-lg tabular-nums text-ink">{weekDone}<span className="text-mute">/{weekTotal}</span></dd>
        </div>
      </dl>
    </Card>}
    </div>
    </div>
  </motion.main>;
}

function Stat({ value, label }: { value: number; label: string }) {
  return <div>
    <span className="font-display text-[2rem] font-medium leading-none tabular-nums text-ink">{value}</span>{" "}
    <span className="text-xs text-mute">{label}</span>
  </div>;
}
