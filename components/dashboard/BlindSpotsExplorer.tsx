"use client";

import Link from "next/link";
import { useState } from "react";
import Toggle from "@/components/ui/Toggle";
import Eyebrow from "@/components/ui/Eyebrow";
import BlindSpotHeatmap from "@/components/dashboard/BlindSpotHeatmap";
import GhostHeatmap from "@/components/dashboard/GhostHeatmap";
import { heatmapDrilldownHref, type PatternsHeatmap } from "@/lib/patterns/getPatternsData";
import type { BiasData, HeatmapTheme } from "@/lib/bias/getBiasData";
import type { GhostHeatmapDelta } from "@/lib/style/snapshots";

const TABS: { id: HeatmapTheme | "phaseSeverity" | "ghostDelta"; label: string }[] = [
  { id: "blunderDensity", label: "Critical moments" },
  { id: "timePressure", label: "Time pressure" },
  { id: "accuracy", label: "Accuracy" },
  { id: "phaseSeverity", label: "Phase × severity" },
  { id: "ghostDelta", label: "Then vs now" },
];
const PHASES = ["opening", "middlegame", "endgame"] as const;
const SEVERITIES = ["high", "medium", "low"] as const;
const PHASE_LABEL: Record<(typeof PHASES)[number], string> = {
  opening: "Opening",
  middlegame: "Middlegame",
  endgame: "Endgame",
};
const SEVERITY_STYLE = {
  high: { text: "text-neg", color: "#fb7185" },
  medium: { text: "text-gold-ink", color: "#fcd34d" },
  low: { text: "text-info", color: "#7dd3fc" },
} as const;

function PhaseSeverity({ heatmap }: { heatmap: PatternsHeatmap }) {
  const maxFlags = Math.max(1, ...PHASES.flatMap((phase) => SEVERITIES.map((severity) => heatmap[phase][severity])));
  return <section>
    <Eyebrow>Flag distribution</Eyebrow>
    <h2 className="mt-2 text-lg font-medium">Phase × severity</h2>
    <p className="mt-1 text-xs leading-5 text-mute">Flag counts per phase and severity — click a cell to filter the archive. Raw counts, not rates.</p>
    <div className="mt-6 grid grid-cols-[minmax(96px,1fr)_repeat(3,minmax(48px,0.7fr))] gap-2 text-center">
      <div />
      {SEVERITIES.map((severity) => <div key={severity} className={`pb-1 text-[10px] uppercase tracking-wider ${SEVERITY_STYLE[severity].text}`}>{severity}</div>)}
      {PHASES.map((phase) => <div key={phase} className="contents">
        <div className="flex items-center text-left text-xs text-ink/70">{PHASE_LABEL[phase]}</div>
        {SEVERITIES.map((severity) => {
          const count = heatmap[phase][severity];
          const opacity = count ? 0.18 + (count / maxFlags) * 0.78 : 0.035;
          return <Link key={`${phase}-${severity}`} href={heatmapDrilldownHref(phase, severity)} className="flex aspect-square max-h-20 items-center justify-center rounded-none border border-line font-mono text-sm tabular-nums text-ink hover:border-line-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink" style={{ backgroundColor: `color-mix(in srgb, ${SEVERITY_STYLE[severity].color} ${Math.round(opacity * 100)}%, transparent)` }} aria-label={`${PHASE_LABEL[phase]}, ${severity}: ${count} flags. Filter games`} title={`${PHASE_LABEL[phase]} · ${severity}: ${count}`}>{count}</Link>;
        })}
      </div>)}
    </div>
  </section>;
}

export default function BlindSpotsExplorer({ bias, heatmap, ghost }: { bias: BiasData; heatmap: PatternsHeatmap; ghost?: GhostHeatmapDelta | null }) {
  const tabs = ghost ? TABS : TABS.filter((tab) => tab.id !== "ghostDelta");
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]["id"]>("blunderDensity");
  const activeTheme = activeTab === "phaseSeverity" || activeTab === "ghostDelta" ? null : activeTab;

  return <div className="space-y-5">
    <Toggle value={activeTab} options={tabs.map((tab) => ({ value: tab.id, label: tab.label }))} onChange={setActiveTab} ariaLabel="Pattern views" />
    {activeTab === "ghostDelta" && ghost ? <section>
      <Eyebrow>How your map changed</Eyebrow>
      <h2 className="mt-2 text-lg font-medium">Then vs now</h2>
      <p className="mb-5 mt-1 text-xs leading-5 text-mute">Flagged-move rate per square, earliest snapshot vs latest. Blue squares cooled off; red squares got worse.</p>
      <GhostHeatmap delta={ghost} />
    </section> : activeTheme ? <section>
      <Eyebrow>Spatial tendencies</Eyebrow>
      <h2 className="mt-2 text-lg font-medium">{tabs.find((tab) => tab.id === activeTheme)?.label}</h2>
      <p className="mb-5 mt-1 text-xs leading-5 text-mute">Square-level move and flag patterns. Hover or focus a square for its counts and linked games.</p>
      <BlindSpotHeatmap key={activeTheme} data={bias} initialTheme={activeTheme} showThemeControls={false} />
    </section> : <div><PhaseSeverity heatmap={heatmap} /></div>}
  </div>;
}
