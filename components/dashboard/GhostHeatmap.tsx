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

function isLightSquare(squareName: string): boolean {
  const fileIdx = squareName.charCodeAt(0) - 97;
  const rankIdx = Number(squareName[1]) - 1;
  return (fileIdx + rankIdx) % 2 === 1;
}

/** Diverging color: steel = cooled off since baseline, flag red = more flags. */
function deltaColor(square: GhostSquare): string {
  const alpha = 0.14 + square.intensity * 0.7;
  if (square.delta > 0.005) return `rgb(var(--heat-tint) / ${alpha})`;
  if (square.delta < -0.005) return `rgb(var(--heat-cool) / ${alpha})`;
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

  return <div className="@container">
  <div className="grid items-start gap-5 @xl:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
    <div className="mx-auto w-full max-w-[500px] @xl:mx-0">
      <div className="board-frame overflow-hidden rounded-lg p-1.5">
        <div className="grid aspect-square w-full grid-cols-8 overflow-hidden rounded-sm border border-line-strong/40" role="group" aria-label="Flag-rate change heatmap" onMouseLeave={() => setHovered(null)}>
          {ordered.map((square, index) => {
            const fileChar = String.fromCharCode(97 + index % 8);
            const rankChar = String(8 - Math.floor(index / 8));
            const name = `${fileChar}${rankChar}`;
            const baseColor = isLightSquare(name) ? "var(--heat-base-light)" : "var(--heat-base-dark)";
            if (!square) return <div key={index} style={{ backgroundColor: baseColor }} className="aspect-square" />;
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
              style={{ backgroundColor: baseColor }}
              className={`relative flex aspect-square items-center justify-center focus:z-10 focus:outline focus:outline-2 focus:outline-baize ${selected?.square === square.square ? "z-10 ring-2 ring-inset ring-ink" : ""} ${href ? "cursor-pointer" : "cursor-default"}`}
              aria-label={`${description}${href ? "; activate to review flagged moves" : ""}`}
              title={description}
            >
              <span aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ backgroundColor: deltaColor(square) }} />
              {fileChar === "a" && <span aria-hidden="true" className="pointer-events-none absolute left-1 top-0.5 font-mono text-[9px] font-semibold leading-none text-ink/55">{rankChar}</span>}
              {rankChar === "1" && <span aria-hidden="true" className="pointer-events-none absolute bottom-0.5 right-1 font-mono text-[9px] font-semibold leading-none text-ink/55">{fileChar}</span>}
            </button>;
          })}
        </div>
      </div>
      <div className="mt-2.5 flex items-center gap-2.5 text-[10px] font-medium text-ink-3">
        <span>Cooled off</span>
        <span className="h-2 flex-1 rounded-full border border-line" style={{ background: "linear-gradient(90deg, rgb(var(--heat-cool)), var(--heat-base-light), rgb(var(--heat-tint)))" }} />
        <span>More flags</span>
      </div>
      <p className="mt-2 text-[11px] leading-5 text-ink-3">{delta.baselineLabel} → {delta.currentLabel}. Only squares with at least 5 moves in both windows are tinted.</p>
    </div>

    <aside className="space-y-3">
      <Card as="section" className="overflow-hidden border-l-[3px] border-l-steel p-4 sm:p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-steel">Square diagnosis</p>
        <p className="notation mt-1 text-5xl font-semibold leading-none tracking-tight text-ink sm:text-6xl">{selected?.square ?? "—"}</p>
        {selected ? <div className="mt-4 space-y-2 border-t border-line pt-3 text-xs leading-5 text-ink-2">
          <p>Flagged rate {selected.delta >= 0 ? "up" : "down"} <span className="notation font-semibold text-ink">{Math.abs(Math.round(selected.delta * 1000) / 10)} pts</span> since {delta.baselineLabel}.</p>
          <p><span className="notation font-semibold text-ink">{selected.flaggedCount}</span> flagged of {selected.moveCount} moves in the recent window.</p>
          {deltaHref(selected) && <Link href={deltaHref(selected)!} className="inline-flex pt-1 font-medium text-baize hover:text-baize-hover">Review flagged moves →</Link>}
        </div> : <p className="mt-2 text-xs text-ink-3">No square has enough moves in both windows to compare.</p>}
      </Card>
      <div className="grid gap-2 sm:grid-cols-2 @xl:grid-cols-1">
        {biggestRiser && biggestRiser.delta > 0.005 && <Card variant="well" className="flex items-center justify-between gap-2 px-3.5 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-flag">Warming up</p>
          <p className="notation text-sm font-semibold text-ink">{biggestRiser.square} <span className="ml-1 text-xs font-normal text-ink-3">+{Math.round(biggestRiser.delta * 1000) / 10} pts</span></p>
        </Card>}
        {biggestCooler && biggestCooler.delta < -0.005 && <Card variant="well" className="flex items-center justify-between gap-2 px-3.5 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-steel">Cooled off</p>
          <p className="notation text-sm font-semibold text-ink">{biggestCooler.square} <span className="ml-1 text-xs font-normal text-ink-3">{Math.round(biggestCooler.delta * 1000) / 10} pts</span></p>
        </Card>}
      </div>
    </aside>
  </div>
  </div>;
}
