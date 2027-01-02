"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import type { NodeId } from "@/lib/skillmap/nodes";
import { skillMapNodeHref } from "@/lib/skillmap/gridModel";
import type { SkillMapTimeline } from "@/lib/skillmap/timeline";
import LegacyProgressLinks from "@/components/skillmap/LegacyProgressLinks";
import SkillMapGrid from "@/components/skillmap/SkillMapGrid";
import TimelineSlider from "@/components/skillmap/TimelineSlider";

const SkillMap3D = dynamic(() => import("@/components/skillmap/SkillMap3D"), { ssr: false, loading: () => <div className="h-[340px] animate-pulse rounded-2xl border border-line bg-well sm:h-[460px]" /> });
type View = "2d" | "3d";

function subscribeDesktop(onChange: () => void) {
  const query = window.matchMedia("(min-width: 768px)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
function subscribeView(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("skillmap-view-change", onChange);
  return () => { window.removeEventListener("storage", onChange); window.removeEventListener("skillmap-view-change", onChange); };
}
function viewSnapshot(): View | null {
  const saved = window.sessionStorage.getItem("skillmap-view");
  return saved === "2d" || saved === "3d" ? saved : null;
}

function desktopSnapshot() { return window.matchMedia("(min-width: 768px)").matches; }
function reducedMotionSnapshot() { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export default function SkillMapClient({ timeline }: { timeline: SkillMapTimeline }) {
  const router = useRouter();
  const desktop = useSyncDesktop();
  const reducedMotion = useSyncReducedMotion();
  const viewOverride = useSyncExternalStore(subscribeView, viewSnapshot, () => null);
  const [selected, setSelected] = useState(Math.max(0, timeline.keyframes.length - 1));
  const [playing, setPlaying] = useState(false);
  const view = viewOverride ?? (desktop ? "3d" : "2d");
  const frame = timeline.keyframes[selected] ?? timeline.keyframes.at(-1) ?? null;

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const timer = window.setTimeout(() => {
      if (selected >= timeline.keyframes.length - 1) setPlaying(false);
      else setSelected((index) => index + 1);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [playing, reducedMotion, selected, timeline.keyframes.length]);

  const chooseNode = useCallback((id: NodeId) => router.push(skillMapNodeHref(id, frame?.index)), [frame?.index, router]);
  function setView(next: View) {
    window.sessionStorage.setItem("skillmap-view", next);
    window.dispatchEvent(new Event("skillmap-view-change"));
  }
  const scores = frame
    ? Object.fromEntries(Object.entries(frame.nodeScores).map(([id, score]) => [id, {
        score,
        sampleSize: frame.nodeSamples[id as NodeId].sampleSize,
        confidence: score === null ? "insufficient" : "ok",
      }])) as Parameters<typeof SkillMapGrid>[0]["scores"]
    : null;

  if (timeline.totalGames < 5) return <div className="space-y-6">
    <Card variant="dashed" className="px-5 py-10 text-center"><h2 className="text-lg font-semibold text-ink">Play more games to populate your skill map</h2><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-mute">Your map becomes useful as saved games and their analysis build up. The skill scores will stay neutral until their sample guards are met.</p></Card>
    <LegacyProgressLinks />
  </div>;

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-ink-3">Six skill signals across {timeline.totalGames.toLocaleString()} saved games.</p>
      <Button type="button" size="sm" variant="secondary" onClick={() => setView(view === "2d" ? "3d" : "2d")} aria-pressed={view === "3d"}>{view === "2d" ? "Show 3D map" : "Show 2D grid"}</Button>
    </div>
    {frame && view === "3d" ? <SkillMap3D frame={frame} onSelect={chooseNode} reducedMotion={reducedMotion} /> : scores ? <SkillMapGrid scores={scores} onSelect={chooseNode} selectedIndex={frame?.index} /> : null}
    <div className="flex flex-wrap items-center gap-3">
      {view === "3d" && <Button type="button" size="sm" variant="secondary" disabled={reducedMotion || timeline.keyframes.length < 2} onClick={() => {
        if (playing) { setPlaying(false); return; }
        setSelected(0); setPlaying(true);
      }}>{reducedMotion ? "Tour off for reduced motion" : playing ? "Pause tour" : "Play improvement tour"}</Button>}
      {view === "3d" && !reducedMotion && <span className="text-[11px] text-ink-3">Drag to rotate, scroll to zoom, choose a node to explore its games.</span>}
    </div>
    <TimelineSlider frames={timeline.keyframes} selected={selected} onChange={(index) => { setPlaying(false); setSelected(index); }} />
    <LegacyProgressLinks />
  </div>;
}

function useSyncDesktop() {
  return useSyncExternalStore(subscribeDesktop, desktopSnapshot, () => false);
}

function useSyncReducedMotion() {
  return useSyncExternalStore(subscribeReducedMotion, reducedMotionSnapshot, () => false);
}
