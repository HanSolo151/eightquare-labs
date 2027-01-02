"use client";

import { useEffect } from "react";
import type { WhatChanged } from "@/lib/dashboard/getSignatureSignals";
import Card from "@/components/ui/Card";
import Eyebrow from "@/components/ui/Eyebrow";
import { trackClient } from "@/lib/analytics/client";
import Link from "next/link";

export default function WhatChangedCard({ data, locked = false }: { data: WhatChanged | null; locked?: boolean }) {
  useEffect(() => {
    if (data && !locked) void trackClient("whatchanged.viewed", { state: data.state });
  }, [data, locked]);
  if (locked) return <Card variant="default" className="border-l-[3px] border-l-steel p-5" data-what-changed-state="locked"><Eyebrow tone="info">What changed</Eyebrow><h2 className="mt-2 text-base font-semibold text-ink">Longitudinal progress is a Pro feature</h2><p className="mt-1 text-sm leading-6 text-ink-2">Your baseline is ready. Pro unlocks the claim and inverse comparisons across your recent games.</p><Link className="mt-3 inline-block text-xs font-semibold text-baize" href="/dashboard/upgrade">Unlock What Changed →</Link></Card>;
  if (!data) return null;

  const title = data.state === "claim" ? "A leak has closed"
    : data.state === "inverse" ? "Your next pattern to watch"
      : data.state === "cold_start" ? "Baseline in progress"
        : "Still building a clear sample";
  const description = data.state === "claim"
    ? `0 ${data.label} in the last ${data.windowDays} days (was ${data.priorCount} in the prior ${data.windowDays} days).`
    : data.state === "inverse"
      ? `That ${data.label} leak is closed; ${data.replacementLabel ?? "another pattern"} is now your #1.`
      : data.state === "cold_start"
        ? `Baseline set — watching ${data.recurringPatternCount} recurring patterns (n=${data.sampleGames}/${data.sampleTarget}).`
        : data.sampleGames < data.sampleTarget
          ? `Not enough games in each 14-day window yet (n=${data.recentWindowGames}/10 recent, ${data.priorWindowGames}/10 prior).`
          : `No recurring pattern has cleared the change guard yet (n=${data.sampleGames}/${data.sampleTarget} in each window).`;

  return <Card variant="default" className="border-l-[3px] border-l-steel p-5" data-what-changed-state={data.state}>
    <Eyebrow tone="info">What changed</Eyebrow>
    <h2 className="mt-2 text-base font-semibold text-ink">{title}</h2>
    <p className="mt-1 text-sm leading-6 text-ink-2">{description}</p>
    {(data.state === "claim" || data.state === "inverse") && (
      <p className="mt-2 text-[11px] text-ink-3">Compared across two rolling {data.windowDays}-day windows · {data.recentWindowGames} recent games · {data.priorWindowGames} prior games.</p>
    )}
  </Card>;
}
