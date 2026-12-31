"use client";

import Link from "next/link";
import { useState } from "react";
import Card from "@/components/ui/Card";
import type { GhostHeatmapDelta, GhostSquare } from "@/lib/style/snapshots";

function deltaHref(square: GhostSquare) {
  if (!square.flaggedPositions.length) return null;
  const positions = square.flaggedPositions.slice(0, 50);
  const params = new URLSearchParams({
    gameIds: [...new Set(positions.map((position) => position.gameId))].join(","),
    occurrences: positions.map((position) => `${position.gameId}:${position.ply}`).join(","),
    occurrenceCount: String(square.flaggedCount),
  });
  return `/dashboard/games?${params.toString()}`;
}

/** Diverging color: steel = cooled off since baseline, flag red = more flags. */
function deltaColor(square: GhostSquare): string {
  const alpha = 0.12 + square.intensity * 0.72;
  if (square.delta > 0.005) return `rgb(194 45 27 / ${alpha})`;
  if (square.delta < -0.005) return `rgb(37 96 143 / ${alpha})`;
  return "transparent";
}

export default function GhostHeatmap({ delta }: { delta: GhostHeatmapDelta }) {
  const [hovered, setHovered] = useState<GhostSquare | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const bySquare = new Map(delta.squares.map((square) => [square.square, square]));
  const ordered = Array.from({ length: 64 }, (_, index) => {
    const file = String.fromCharCode(97 + index % 8);
    const rank = 8 - Math.floor(index / 8);
    return bySquare.get(`${file}${rank}`);
  });
  const selected = hovered ?? delta.squares.find((square) => square.square === selectedName) ?? delta.squares[0];
  const biggestRiser = [...delta.squares].sort((a, b) => b.delta - a.delta)[0];
  const biggestCooler = [...delta.squares].sort((a, b) => a.delta - b.delta)[0];

  return <div className="grid items-start gap-6 lg:grid-cols-[minmax(300px,520px)_minmax(240px,1fr)]">
    <div>
      <div className="grid aspect-square w-full grid-cols-8 overflow-hidden rounded-none border border-line-strong bg-transparent" role="group" aria-label="Flag-rate change heatmap" onMouseLeave={() => setHovered(null)}>
        {ordered.map((square, index) => {
          if (!square) return <div key={index} className="aspect-square border border-line" />;
          const pct = Math.round(square.delta * 1000) / 10;
          const description = `${square.square}: flagged rate ${pct >= 0 ? "+" : ""}${pct} points vs ${delta.baselineLabel} · ${square.flaggedCount} flagged of ${square.moveCount} moves now`;
          const href = deltaHref(square);
          return <button
            key={square.square}
            type="button"
            onMouseEnter={() => setHovered(square)}
            onFocus={() => setHovered(square)}
            onBlur={() => setHovered(null)}
            onClick={() => { setSelectedName(square.square); setHovered(null); }}
            style={{ backgroundColor: deltaColor(square) }}
            className={`flex aspect-square items-center justify-center border border-line font-mono text-[9px] text-ink/55 focus:z-10 focus:outline focus:outline-2 focus:outline-ink ${href ? "cursor-pointer" : "cursor-default"}`}
            aria-label={`${description}${href ? "; activate to review flagged moves" : ""}`}
            title={description}
          >{square.square}</button>;
        })}
      </div>
      <div className="mt-3 flex items-center gap-2 text-[10px] text-mute">
        <span>Cooled off</span>
        <span className="h-2.5 flex-1 rounded-full" style={{ background: "linear-gradient(90deg, rgb(37 96 143), transparent, rgb(194 45 27))" }} />
        <span>More flags</span>
      </div>
      <p className="mt-2 text-[10px] leading-5 text-mute">{delta.baselineLabel} → {delta.currentLabel}. Each square compares its flagged-move rate then vs now; only squares with at least 5 moves in both windows are colored.</p>
    </div>

    <aside className="space-y-3">
      <Card as="section" className="h-[330px] overflow-hidden border-line bg-panel/50 p-4 sm:p-5">
        <p className="text-[10px] uppercase tracking-[0.2em] text-mute">Square diagnosis</p>
        <p className="mt-1 font-mono text-6xl font-semibold tracking-tight text-ink">{selected?.square ?? "—"}</p>
        {selected ? <div className="mt-4 space-y-1.5 border-t border-line pt-3 text-xs leading-5 text-ink/70">
          <p>Flagged rate {selected.delta >= 0 ? "up" : "down"} {Math.abs(Math.round(selected.delta * 1000) / 10)} points since {delta.baselineLabel}.</p>
          <p>{selected.flaggedCount} flagged of {selected.moveCount} moves in the recent window.</p>
          {deltaHref(selected) && <Link href={deltaHref(selected)!} className="inline-flex pt-1 text-gold-ink hover:text-ink">Review flagged moves →</Link>}
        </div> : <p className="mt-2 text-xs text-mute">No square has enough moves in both windows to compare.</p>}
      </Card>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
        {biggestRiser && biggestRiser.delta > 0.005 && <Card variant="muted" className="p-3">
          <p className="text-[10px] uppercase tracking-wider text-mute">Warming up</p>
          <p className="mt-1.5 text-sm text-ink">{biggestRiser.square} <span className="ml-1 text-xs text-mute">+{Math.round(biggestRiser.delta * 1000) / 10} pts</span></p>
        </Card>}
        {biggestCooler && biggestCooler.delta < -0.005 && <Card variant="muted" className="p-3">
          <p className="text-[10px] uppercase tracking-wider text-mute">Cooled off</p>
          <p className="mt-1.5 text-sm text-ink">{biggestCooler.square} <span className="ml-1 text-xs text-mute">{Math.round(biggestCooler.delta * 1000) / 10} pts</span></p>
        </Card>}
      </div>
    </aside>
  </div>;
}
