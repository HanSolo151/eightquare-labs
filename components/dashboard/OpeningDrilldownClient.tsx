"use client";

import { useState } from "react";
import PositionSpar from "@/components/board/PositionSpar";
import type { DrilldownNode } from "@/lib/openings/getOpeningDrilldown";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import Pill from "@/components/ui/Pill";
import CardHeader from "@/components/ui/CardHeader";
import Eyebrow from "@/components/ui/Eyebrow";

export function OpeningDrilldownClient({ nodes, initialNode }: { nodes: DrilldownNode[]; initialNode: DrilldownNode | null }) {
  const [selected, setSelected] = useState(initialNode);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,420px)]">
      <Card variant="muted" className="p-5">
        <CardHeader eyebrow="Opening path" title="Your moves in this opening" detail="Select a move to start a spar from the position just before it." />
        {nodes.length === 0 ? <p className="mt-4 text-sm text-mute">No player moves found in the first 14 plies.</p> : (
          <ol className="mt-4 space-y-2">
            {nodes.map((node) => {
              const active = selected?.fenBefore === node.fenBefore && selected.san === node.san;
              return <li key={`${node.ply}-${node.fenBefore}-${node.san}`} style={{ paddingLeft: `${(node.ply % 16) * 0.5}rem` }}>
                <Button type="button" onClick={() => setSelected(node)} aria-pressed={active} variant={active ? "primary" : "ghost"} className="w-full justify-start text-left">
                  <span className="font-mono">{Math.floor(node.ply / 2) + 1}{node.ply % 2 ? "…" : "."} {node.san}</span>
                  <span className="text-xs text-mute">{node.occurrences}×</span>
                  {node.flaggedCount > 0 && <Pill variant="negative">{node.flaggedCount} review markers · {Math.round(node.avgCpLoss ?? 0)} cp avg</Pill>}
                </Button>
              </li>;
            })}
          </ol>
        )}
      </Card>
      {selected ? <Card variant="muted" className="sm:p-5">
        <Eyebrow className="mb-3">Spar from before {selected.san}</Eyebrow>
        <PositionSpar fen={selected.fenBefore} humanColor={selected.playerColor} maiaRating={selected.maiaRating} humanRating={selected.humanRating} opponentUsername={selected.opponentUsername} effectiveRatingFires={selected.effectiveRatingFires} resolution={selected.resolutionTarget} />
      </Card> : <Card variant="dashed" className="text-sm text-mute">No replayable positions in this opening.</Card>}
    </div>
  );
}
