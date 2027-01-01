import Link from "next/link";
import type { JourneyEvent, JourneyKind } from "@/lib/dashboard/getJourneyEvents";
import Card from "@/components/ui/Card";

const kindRail: Record<JourneyKind, string> = {
  archive: "border-l-steel",
  analysis: "border-l-info",
  pattern: "border-l-flag",
  record: "border-l-baize",
  practice: "border-l-accent2",
  milestone: "border-l-warn",
  strength: "border-l-pos",
};

const kindLabel: Record<JourneyKind, string> = {
  archive: "Archive",
  analysis: "Analysis",
  pattern: "Pattern",
  record: "Record",
  practice: "Practice",
  milestone: "Milestone",
  strength: "Strength",
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function EventRow({ event }: { event: JourneyEvent }) {
  const rail = `border-l-[3px] py-2.5 pl-3.5 ${kindRail[event.kind]}`;
  const body = <>
    <span className="flex flex-wrap items-baseline gap-x-2">
      <span className="font-mono text-[11px] tabular-nums text-ink-3">{formatDate(event.date)}</span>
      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-3">{kindLabel[event.kind]}</span>
    </span>
    <span className="mt-0.5 block text-sm font-medium leading-snug text-ink">{event.title}</span>
    <span className="mt-0.5 block text-xs leading-5 text-ink-3">{event.detail}</span>
  </>;
  return event.href
    ? <Link href={event.href} className={`block ${rail} transition-colors hover:bg-well/50`} title={event.title}>{body}</Link>
    : <div className={rail}>{body}</div>;
}

export default function PrepTimeline({
  events,
  next,
}: {
  events: JourneyEvent[];
  next: { href: string; label: string } | null;
}) {
  if (events.length === 0 && !next) return null;
  // Oldest → newest top to bottom, "Up next" closing the line at the bottom.
  const shown = [...events.slice(0, 10)].reverse();
  return <Card variant="default" className="p-4 sm:p-5">
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight text-ink">Prep so far</h2>
        <p className="mt-0.5 text-xs text-ink-3">Milestones from your archive.</p>
      </div>
      <Link href="/dashboard/signature/timeline" className="shrink-0 text-xs font-medium text-baize hover:text-baize-hover">Full timeline →</Link>
    </div>
    <ol className="divide-y divide-line/70">
      {shown.map((event) => <li key={event.id}><EventRow event={event} /></li>)}
      {next && <li>
        <Link href={next.href} className="flex items-center justify-between gap-3 border-l-[3px] border-l-baize bg-baize-wash/50 py-2.5 pl-3.5 transition-colors hover:bg-baize-wash" title={next.label}>
          <span className="min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-baize">Up next</span>
            <span className="mt-0.5 block truncate text-sm font-semibold text-ink">{next.label}</span>
          </span>
          <span className="shrink-0 text-xs font-medium text-baize">Continue →</span>
        </Link>
      </li>}
    </ol>
  </Card>;
}
