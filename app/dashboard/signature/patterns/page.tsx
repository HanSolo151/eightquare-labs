import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getPatternsData, weaknessPatternGamesHref, weaknessPatternTagHref } from "@/lib/patterns/getPatternsData";
import BlindSpotsExplorer from "@/components/dashboard/BlindSpotsExplorer";
import PageHeader from "@/components/ui/PageHeader";
import PatternProgress from "@/components/dashboard/PatternProgress";
import { getPatternProgressDeltas } from "@/lib/dashboard/getSignatureSignals";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import Card from "@/components/ui/Card";
import Pill from "@/components/ui/Pill";

export default function SignaturePatternsPage({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  return <Suspense fallback={<DashboardPageFallback />}><PatternsPageContent searchParams={searchParams} /></Suspense>;
}

async function PatternsPageContent({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  const [query, session] = await Promise.all([searchParams, auth()]);
  const userId = getSessionUserId(session);
  if (!userId) return <EmptyState />;
  const source = await resolveSourceFilter(query.source);
  const [data, patternProgress] = await Promise.all([
    getPatternsData(userId, source),
    getPatternProgressDeltas(userId, source),
  ]);

  return (
    <div className="space-y-7 pb-12">
      <PageHeader eyebrow="Progress / patterns" title="Patterns in your games" description="Explore recurring positions and board regions that can suggest a useful next thing to practice. These are clues from engine analysis, not a verdict on your play." aside={<div className="text-xs text-neutral-400"><span className="text-white">{data.meta.gamesEvaluated}</span> / {data.meta.gamesFetched} evaluated · signal confidence <span className="capitalize">{data.meta.confidence}</span></div>} />

      <BlindSpotsExplorer bias={data.bias} heatmap={data.heatmap} />

      <PatternProgress items={patternProgress} />

      <div className="grid gap-7 border-t border-white/10 pt-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Card as="section" className="p-5">
          <SectionTitle eyebrow="Ideas by phase" title="Positions worth a second look" detail="Moves where the engine score changed significantly, grouped by phase. A marker is a place to get curious, not a verdict." />
          {data.weaknessPatterns.length === 0 ? <Empty>No recurring patterns have emerged yet. More analyzed games will help the picture take shape.</Empty> : <ol className="mt-4 divide-y divide-white/[0.07] border-t border-white/[0.07]">
            {data.weaknessPatterns.map((pattern) => {
              const gamesHref = weaknessPatternGamesHref(pattern.occurrences);
              return <li key={pattern.id} className="py-4">
              <div className="flex items-start justify-between gap-3"><p className="text-sm leading-5 text-neutral-100">{pattern.description}</p>{gamesHref ? <Link href={gamesHref} aria-label={`Review ${pattern.occurrenceCount} occurrences of ${pattern.description}`} className="shrink-0 font-mono text-xs text-neutral-400 hover:text-white">×{pattern.occurrenceCount} →</Link> : <span className="shrink-0 font-mono text-xs text-neutral-500">×{pattern.occurrenceCount}</span>}</div>
              {pattern.tags.length > 0 && <ul className="mt-3 flex flex-wrap gap-1.5">{pattern.tags.map((tag) => {
                const tagHref = weaknessPatternTagHref(tag, pattern.occurrences);
                return <li key={tag}>{tagHref
                  ? <Link href={tagHref} aria-label={`Filter this pattern's games by ${tag}`}><Pill>{tag}</Pill></Link>
                  : <Pill>{tag}</Pill>}
                </li>;
              })}</ul>}
              {gamesHref && <p className="mt-3"><Link href={gamesHref} className="text-[11px] text-neutral-400 hover:text-white">Review matching games and moves</Link></p>}
              <p className="mt-3 text-[10px] text-neutral-600">Seen {new Date(pattern.firstSeenAt).toLocaleDateString()} – {new Date(pattern.lastSeenAt).toLocaleDateString()}</p>
            </li>;})}
          </ol>}
        </Card>

        <Card as="section" className="p-5">
          <SectionTitle eyebrow="Spatial tendencies" title="Your board map" detail="See where engine-marked moves have appeared across squares, ranks, files, and diagonals." />
          {data.bias.meetsThreshold ? <div className="mt-5 border-t border-white/[0.07] pt-4">
            <p className="text-sm text-neutral-200">Computed from {data.bias.sampleSize} flagged moves</p>
            {data.bias.caption && <p className="mt-2 text-xs leading-5 text-neutral-400">{data.bias.caption}</p>}
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {([ ["Ranks", data.bias.axes.ranks], ["Files", data.bias.axes.files], ["Diagonals", data.bias.axes.diagonals] ] as const).map(([title, entries]) => (
                <div key={title}>
                  <h3 className="text-xs font-medium text-neutral-200">{title}</h3>
                  {entries.length > 0 ? <ul className="mt-2 space-y-1.5">
                    {entries.slice(0, 3).map((entry) => <li key={entry.label} className="flex justify-between gap-2 text-[11px] text-neutral-400">
                      <span>{entry.label}</span><span className="shrink-0 font-mono tabular-nums">{(entry.flaggedRate * 100).toFixed(1)}% <span className="text-neutral-600">({entry.flaggedCount}/{entry.moveCount})</span></span>
                    </li>)}
                  </ul> : <p className="mt-2 text-[11px] leading-4 text-neutral-500">No aggregate has enough moves yet.</p>}
                </div>
              ))}
            </div>
          </div> : <Empty>{`Your board map is still taking shape: ${data.bias.sampleSize} of 20 useful positions so far. Bring in more games to see steadier patterns.`}</Empty>}
          <Link href="/dashboard/games" className="mt-5 inline-flex text-xs text-amber-200 hover:text-amber-100">Explore the game archive <span aria-hidden="true" className="ml-2">→</span></Link>
        </Card>
      </div>
    </div>
  );
}

function SectionTitle({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) {
  return <div><p className="text-[10px] uppercase tracking-[0.2em] text-neutral-500">{eyebrow}</p><h2 className="mt-2 text-lg font-medium">{title}</h2><p className="mt-1 text-xs leading-5 text-neutral-500">{detail}</p></div>;
}

function Empty({ children }: { children: string }) {
  return <Card variant="dashed" className="mt-5 text-xs leading-5 text-neutral-500">{children}</Card>;
}

function EmptyState() {
  return <Card variant="dashed" className="px-6 py-12 text-center"><p className="text-lg">Session unavailable</p><p className="mt-2 text-sm text-neutral-500">Sign in again to view persisted pattern data.</p></Card>;
}
