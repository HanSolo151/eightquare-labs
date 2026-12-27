"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import type { UserProfileCache } from "@/lib/profile-cache-types";
import { loadProfile } from "@/lib/profile-cache";
import PageHeader from "@/components/ui/PageHeader";
import Pill from "@/components/ui/Pill";
import Button from "@/components/ui/Button";

interface HomeSummary {
  resolvedKeys: string[];
  weeklyResolvedCount: number;
  totalGames: number;
  evaluatedGames: number;
  recentGames: Array<{
    gameId: string;
    opponentUsername: string;
    result: string;
    openingName: string | null;
    playedAt: number | null;
  }>;
}

function SectionLabel({ index, children }: { index: string; children: string }) {
  return <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-3.5 py-1.5 text-[10px] uppercase tracking-[0.24em] text-neutral-400 backdrop-blur-sm">
    <span className="text-amber-300/90">{index}</span><span>{children}</span>
  </p>;
}

export default function HomeScreen({ userId }: { userId: string }) {
  const [profile, setProfile] = useState<UserProfileCache | null>(null);
  const [summary, setSummary] = useState<HomeSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const lead = unresolvedFlags[0];
  const latestGame = summary?.recentGames[0];
  const weekTotal = 7;
  const weekDone = Math.min(summary?.weeklyResolvedCount ?? 0, weekTotal);
  return <motion.main initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="mx-auto max-w-6xl pb-12">
    <PageHeader eyebrow="Your chess, at your pace" title="Make your next move" description="Pick up a position from one of your games, explore what else was possible, and keep building your feel for the board." aside={profile && profile.pendingNewGamesCount > 0 ? <Pill role="status" variant="primary"><Link href="/dashboard/games#game-sync">{profile.pendingNewGamesCount} new games · ready to add</Link></Pill> : undefined} />

    {lead ? <div className="relative mt-8 overflow-hidden rounded-3xl border border-white/10 bg-black/60 bg-checker">
      <div className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div className="relative p-6 sm:p-10">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/[0.04] to-transparent" />
          <SectionLabel index="01">A position from your games</SectionLabel>
          <p className="relative mt-5 font-mono text-5xl font-semibold tracking-tight text-neutral-100 sm:text-6xl">{lead.san}</p>
          <p className="relative mt-4 text-base text-neutral-400">
            From your game with {lead.opponentUsername} · move {lead.moveNumber}
          </p>
          <p className="relative mt-2 max-w-md text-sm leading-6 text-neutral-500">Try a different line and see what the position was asking you to notice.</p>
          <Button href={`/dashboard/games/${encodeURIComponent(lead.internalGameId)}?ply=${lead.ply}`} variant="primary" size="md" className="relative mt-6">Explore this position <span aria-hidden="true">→</span></Button>
        </div>
        <div className="relative hidden min-h-[280px] overflow-hidden border-l border-white/[0.06] lg:block">
          <Image src="/brand/mascot.jpeg" alt="" aria-hidden="true" width={626} height={390} className="absolute inset-0 h-full w-full object-cover object-center opacity-90" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/20 to-transparent" />
        </div>
      </div>
    </div> : <section className="mt-8">
      <div className="flex flex-col gap-5 rounded-3xl border border-white/10 bg-white/[0.035] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <SectionLabel index="01">Your next position</SectionLabel>
          <p className="mt-4 text-xl font-medium tracking-tight text-neutral-100">{profile && summary ? summary.totalGames > 0 ? "You’re all caught up on saved positions." : "Bring your first game into the library." : "Getting your chess space ready…"}</p>
          <p className="mt-2 max-w-xl text-sm leading-6 text-neutral-500">{profile && summary ? summary.totalGames > 0 ? "Pick a game you have played and find a new idea to explore." : "Connect a chess account or sync a game to start your personal chess library." : "Your games and practice ideas will show up here."}</p>
          {error && <p role="alert" className="mt-2 text-xs text-amber-200">{error}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button href={latestGame ? `/dashboard/games/${encodeURIComponent(latestGame.gameId)}` : "/dashboard/games"} variant="primary" size="md">{latestGame ? "Replay your latest game" : "Open your game library"} <span aria-hidden="true">→</span></Button>
          {latestGame && <Button href="/dashboard/games" size="md">Browse games</Button>}
        </div>
      </div>
    </section>}

    <section className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.025] px-5 py-4 sm:flex sm:items-center sm:gap-5">
      <div className="flex items-center justify-between gap-4 sm:min-w-48">
        <SectionLabel index="02">Weekly practice</SectionLabel>
        <p className="font-mono text-xs tabular-nums text-neutral-400 sm:hidden">{weekDone} / {weekTotal}</p>
      </div>
      <div className="mt-3 flex-1 sm:mt-0">
        <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]" role="progressbar" aria-label="Positions explored this week" aria-valuemin={0} aria-valuemax={weekTotal} aria-valuenow={weekDone}>
          <div className="h-full rounded-full bg-amber-300 transition-[width]" style={{ width: `${(weekDone / weekTotal) * 100}%` }} />
        </div>
        <p className="mt-2 text-[11px] text-neutral-500">A little practice adds up. Pick it back up whenever you like.</p>
      </div>
      <p className="mt-3 hidden shrink-0 font-mono text-xs tabular-nums text-neutral-400 sm:mt-0 sm:block">{weekDone} / {weekTotal} positions</p>
    </section>

    <section className="mt-10">
        <div className="flex items-center justify-between gap-4">
          <div><p className="text-[10px] font-medium uppercase tracking-[0.2em] text-neutral-500">Keep the thread going</p><h2 className="mt-1 text-lg font-medium text-neutral-100">Recent games</h2></div>
          <Link href="/dashboard/games" className="text-xs text-neutral-400 hover:text-white">All games →</Link>
        </div>
        {summary?.recentGames.length ? <ul className="mt-2 divide-y divide-white/[0.07]">
          {summary.recentGames.map((game) => <li key={game.gameId}>
            <Link href={`/dashboard/games/${encodeURIComponent(game.gameId)}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm hover:text-white">
              <span className="text-neutral-200">vs {game.opponentUsername}<span className="ml-3 text-xs capitalize text-neutral-500">{game.result}</span></span>
              <span className="text-xs text-neutral-500">{game.openingName ?? "Opening unavailable"}</span>
            </Link>
          </li>)}
        </ul> : <p className="py-4 text-sm text-neutral-500">{summary ? "No games are saved yet." : "Recent games will appear here."}</p>}
    </section>
  </motion.main>;
}
