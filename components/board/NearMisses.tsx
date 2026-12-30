"use client";

import { useState } from "react";
import Link from "next/link";
import type { NearMissItem } from "@/lib/ghost/getNearMisses";
import Toggle from "@/components/ui/Toggle";
import Card from "@/components/ui/Card";

export default function NearMisses({ items }: { items: NearMissItem[] }) {
  const [mode, setMode] = useState<"flipped" | "chance">("flipped");
  const visible = items.filter((item) => item.mode === mode);
  return <section className="mt-8 border-t border-line pt-6">
    <p className="text-xs uppercase tracking-[0.22em] text-mute">Close games</p>
    <h2 className="mt-2 text-lg font-medium text-ink">Close calls in your saved games</h2>
    <p className="mt-1 max-w-2xl text-xs leading-5 text-mute">Positions where a game could have turned. They are interesting moments to explore, not promises about the result.</p>
    <div className="mt-4"><Toggle value={mode} options={[{ value: "flipped", label: "Winning edge dropped" }, { value: "chance", label: "Had a +1.0 pawn chance" }]} onChange={setMode} ariaLabel="Near miss filter" /></div>
    {visible.length ? <ul className="mt-3 divide-y divide-line">
      {visible.slice(0, 8).map((item) => <li key={`${item.gameId}:${item.ply}:${item.mode}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
        <span className="font-mono text-sm text-ink">{item.san}</span>
        <span className="text-xs text-mute">vs. {item.opponentUsername} · {item.result} · {item.openingName ?? "opening unknown"}</span>
        <span className="ml-auto text-xs tabular-nums text-pos">{item.mode === "flipped" ? `${(item.cp / 100).toFixed(1)} pawn swing` : `+${(item.cp / 100).toFixed(1)} pawns`}</span>
        <Link href={`/dashboard/games/${encodeURIComponent(item.gameId)}?ply=${item.ply}`} className="w-full text-xs text-gold-ink hover:text-gold-ink">Review position →</Link>
      </li>)}
    </ul> : <Card variant="dashed" className="mt-4 text-xs text-mute">No close positions in this view yet. As your archive grows, new moments will show up here.</Card>}
  </section>;
}
