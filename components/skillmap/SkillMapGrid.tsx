"use client";

import Link from "next/link";
import type { NodeId, NodeScore } from "@/lib/skillmap/nodes";
import { NODE_DEFINITIONS, scoreColor } from "@/lib/skillmap/nodes";
import { radarVertices, skillMapNodeHref } from "@/lib/skillmap/gridModel";

export default function SkillMapGrid({ scores, onSelect, selectedIndex }: { scores: Record<NodeId, NodeScore>; onSelect?: (id: NodeId) => void; selectedIndex?: number }) {
  const center = 50;
  const maximumRadius = 35;
  const points = radarVertices(Object.fromEntries(NODE_DEFINITIONS.map((node) => [node.id, scores[node.id].score])) as Record<NodeId, number | null>)
    .map(([x, y]) => `${x},${y}`).join(" ");
  return <div className="grid gap-4 lg:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.2fr)]">
    <div className="grid min-h-64 place-items-center rounded-2xl border border-line bg-sheet p-3">
      <svg viewBox="0 0 100 100" className="h-full max-h-72 w-full" role="img" aria-label="Radar chart of six chess skill scores">
        {[12, 24, 35].map((radius) => <polygon key={radius} points={NODE_DEFINITIONS.map((_, index) => {
          const angle = -Math.PI / 2 + (index * Math.PI * 2) / NODE_DEFINITIONS.length;
          return `${center + Math.cos(angle) * radius},${center + Math.sin(angle) * radius}`;
        }).join(" ")} fill="none" stroke="var(--line)" strokeWidth="0.45" />)}
        {NODE_DEFINITIONS.map((node, index) => {
          const angle = -Math.PI / 2 + (index * Math.PI * 2) / NODE_DEFINITIONS.length;
          return <line key={node.id} x1={center} y1={center} x2={center + Math.cos(angle) * maximumRadius} y2={center + Math.sin(angle) * maximumRadius} stroke="var(--line)" strokeWidth="0.45" />;
        })}
        <polygon points={points} fill="var(--baize)" fillOpacity="0.16" stroke="var(--baize)" strokeWidth="1.2" />
        {NODE_DEFINITIONS.map((node, index) => {
          const angle = -Math.PI / 2 + (index * Math.PI * 2) / NODE_DEFINITIONS.length;
          const score = scores[node.id].score;
          const radius = score === null ? 5 : (score / 100) * maximumRadius;
          return <circle key={node.id} cx={center + Math.cos(angle) * radius} cy={center + Math.sin(angle) * radius} r="2" fill={scoreColor(score)} stroke="var(--baize)" strokeWidth="0.7" />;
        })}
      </svg>
    </div>
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {NODE_DEFINITIONS.map((node) => {
        const result = scores[node.id];
        return <Link key={node.id} href={skillMapNodeHref(node.id, selectedIndex)} onClick={() => onSelect?.(node.id)} className="rounded-xl border border-line bg-sheet p-3 transition-colors hover:border-baize/50 hover:bg-baize-wash/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-baize">
          <span className="flex items-center justify-between gap-2 text-xs font-semibold text-ink"><span>{node.label}</span><span className="size-2.5 rounded-full" style={{ backgroundColor: scoreColor(result.score) }} /></span>
          <span className="notation mt-2 block text-2xl font-semibold tabular-nums text-ink">{result.score === null ? "—" : Math.round(result.score)}</span>
          <span className="mt-1 block text-[10px] text-ink-3">{result.score === null ? `Sample n=${result.sampleSize}/${node.sampleGuard}` : `Based on ${result.sampleSize} games`}</span>
        </Link>;
      })}
    </div>
  </div>;
}
