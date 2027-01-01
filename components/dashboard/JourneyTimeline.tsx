import Link from "next/link";
import type { JourneyEvent, JourneyKind } from "@/lib/dashboard/getJourneyEvents";

const kindMeta: Record<JourneyKind, { label: string; rail: string }> = {
  archive: { label: "Archive", rail: "border-l-steel" },
  analysis: { label: "Analysis", rail: "border-l-info" },
  pattern: { label: "Pattern", rail: "border-l-flag" },
  record: { label: "Record", rail: "border-l-baize" },
  practice: { label: "Practice", rail: "border-l-accent2" },
  milestone: { label: "Milestone", rail: "border-l-warn" },
  strength: { label: "Strength", rail: "border-l-pos" },
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function JourneyRow({ event }: { event: JourneyEvent }) {
  const meta = kindMeta[event.kind];
  const body = <>
    <span className="w-24 shrink-0 pt-0.5 font-mono text-[11px] tabular-nums text-ink-3">{formatDate(event.date)}</span>
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-sm font-medium text-ink">{event.title}</span>
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-3">{meta.label}</span>
      </span>
      <span className="mt-0.5 block text-xs leading-5 text-ink-3">{event.detail}</span>
    </span>
    {event.href && <span className="shrink-0 self-center text-xs font-medium text-baize">Open →</span>}
  </>;
  const rail = `flex items-start gap-4 border-l-[3px] py-3 pl-4 ${meta.rail}`;
  return event.href
    ? <Link href={event.href} className={`${rail} transition-colors hover:bg-well/50`}>{body}</Link>
    : <div className={rail}>{body}</div>;
}

/** Vertical evidence timeline — newest first. Server-safe (no client hooks). */
export default function JourneyTimeline({ events }: { events: JourneyEvent[] }) {
  if (events.length === 0) {
    return <p className="text-sm text-ink-3">Milestones will appear here as your archive grows — sync games, finish analysis, and resolve positions.</p>;
  }
  return <ol className="divide-y divide-line">
    {events.map((event) => <li key={event.id}><JourneyRow event={event} /></li>)}
  </ol>;
}
