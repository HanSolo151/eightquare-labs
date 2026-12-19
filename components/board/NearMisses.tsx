"use client";

import { useState } from "react";
import Link from "next/link";
import type { NearMissItem } from "@/lib/ghost/getNearMisses";
import Toggle from "@/components/ui/Toggle";
import Card from "@/components/ui/Card";

export default function NearMisses({ items }: { items: NearMissItem[] }) {
  const [mode, setMode] = useState<"flipped" | "chance">("flipped");
  const visible = items.filter((item) => item.mode === mode);
  return <section className="mt-8 border-t border-white/10 pt-6">
    <p className="text-xs uppercase tracking-[0.22em] text-emerald-300">Streak Ghosts</p>
    <h2 className="mt-2 text-lg font-medium text-neutral-100">Close calls in your saved games</h2>
    <p className="mt-1 max-w-2xl text-xs leading-5 text-neutral-500">A retrospective scan of evaluated losses and draws. These lines show positions from the saved engine analysis; they do not prove the outcome would have changed.</p>
    <div className="mt-4"><Toggle value={mode} options={[{ value: "flipped", label: "Winning edge dropped" }, { value: "chance", label: "Had a +1.0 pawn chance" }]} onChange={setMode} ariaLabel="Near miss filter" /></div>
    {visible.length ? <ul className="mt-3 divide-y divide-white/10">
      {visible.slice(0, 8).map((item) => <li key={`${item.gameId}:${item.ply}:${item.mode}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
        <span className="font-mono text-sm text-neutral-100">{item.san}</span>
        <span className="text-xs text-neutral-400">vs. {item.opponentUsername} · {item.result} · {item.openingName ?? "opening unknown"}</span>
        <span className="ml-auto text-xs tabular-nums text-emerald-200">{item.mode === "flipped" ? `${(item.cp / 100).toFixed(1)} pawn swing` : `+${(item.cp / 100).toFixed(1)} pawns`}</span>
        <Link href={`/dashboard/games/${encodeURIComponent(item.gameId)}?ply=${item.ply}`} className="w-full text-xs text-emerald-300 hover:text-emerald-200">Review position →</Link>
      </li>)}
    </ul> : <Card variant="dashed" className="mt-4 text-xs text-neutral-500">No matching evaluated losses or draws found in the recent saved games.</Card>}
  </section>;
}
