"use client";

import type { SkillMapKeyframe } from "@/lib/skillmap/timeline";

export default function TimelineSlider({ frames, selected, onChange }: {
  frames: SkillMapKeyframe[];
  selected: number;
  onChange: (index: number) => void;
}) {
  if (frames.length === 0) return null;
  const frame = frames[selected] ?? frames.at(-1)!;
  const date = new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(frame.timestamp);
  return <section className="rounded-xl border border-line bg-sheet px-4 py-3" aria-label="Skill history timeline">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <label htmlFor="skillmap-timeline" className="text-xs font-semibold text-ink">Timeline</label>
      <p className="notation text-xs text-ink-2">{frame.rating === null ? "Rating unavailable" : `Rating: ${frame.rating}`} <span className="text-ink-3">| {date}</span></p>
    </div>
    <input id="skillmap-timeline" aria-label="Skill timeline position" className="mt-3 w-full accent-[var(--baize)]" type="range" min={0} max={frames.length - 1} step={1} value={selected} onChange={(event) => onChange(Number(event.currentTarget.value))} />
    <div className="mt-1 flex overflow-x-auto" aria-hidden="true">
      {frames.map((item, index) => <span key={item.index} className={`min-w-0 flex-1 text-center font-mono text-[9px] tabular-nums ${index === selected ? "font-bold text-baize" : "text-ink-3"}`}>
        {item.rating === null ? "·" : item.rating}
      </span>)}
    </div>
  </section>;
}
