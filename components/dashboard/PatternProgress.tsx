import type { PatternProgressDelta } from "@/lib/dashboard/getSignatureSignals";
import ClaimCard from "@/components/dashboard/ClaimCard";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";

const TREND_STYLE = {
  improving: "text-pos",
  steady: "text-ink/70",
  worsening: "text-gold-ink",
  baseline: "text-info",
  untrained: "text-gold-ink",
} as const;

function phaseLabel(phase: PatternProgressDelta["phase"]) {
  return phase === "middlegame" ? "Middlegame" : phase === "endgame" ? "Endgame" : "Opening";
}

function evidenceHref(item: PatternProgressDelta) {
  const evidence = item.evidence.slice(0, 50);
  const params = new URLSearchParams({
    gameIds: [...new Set(evidence.map((entry) => entry.gameId))].join(","),
    occurrences: evidence.map((entry) => `${entry.gameId}:${entry.ply}`).join(","),
    occurrenceCount: String(item.evidence.length),
  });
  return `/dashboard/games?${params.toString()}`;
}

function replayHref(entry: PatternProgressDelta["evidence"][number]) {
  return `/dashboard/games/${encodeURIComponent(entry.gameId)}?ply=${entry.ply}`;
}

function drillHref(entry: PatternProgressDelta["evidence"][number]) {
  return `${replayHref(entry)}&spar=1`;
}

function lossInPawns(cp: number) {
  return `${(cp / 100).toFixed(1)} pawns`;
}

function PhaseEvidence({ item, featured = false }: { item: PatternProgressDelta; featured?: boolean }) {
  const worst = [...item.evidence].sort((a, b) => b.cpLoss - a.cpLoss).slice(0, 3);
  const worstPosition = worst[0] ?? item.evidence[0];
  const cpChange = item.beforeAvgCp - item.afterAvgCp;
  const title = featured ? `A pattern to practice: ${phaseLabel(item.phase)}` : phaseLabel(item.phase);

  return <div className={featured ? "" : "pt-2"}>
    {featured ? <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-ink">{title}</h3> : <h3 className="text-sm font-medium text-ink">{phaseLabel(item.phase)} moments</h3>}
    {featured
          ? <div className="mt-3"><ClaimCard stat={lossInPawns(item.beforeAvgCp)} claim={`${title}.`} context={`Average engine evaluation change across ${item.beforeCount} moments in ${item.beforeGameCount} ${item.beforeGameCount === 1 ? "game" : "games"}.`} /></div>
      : <p className="mt-2 text-sm leading-6 text-ink">
        Average engine evaluation change: <strong className="font-semibold text-ink">{lossInPawns(item.beforeAvgCp)}</strong>
        <span className="ml-2 text-xs text-mute">{item.beforeCount} moments across {item.beforeGameCount} {item.beforeGameCount === 1 ? "game" : "games"}</span>
      </p>}
    {item.trend === "baseline" || item.trend === "untrained" ? <p className="mt-1 text-xs text-mute">{item.trend === "baseline" ? "Your baseline is set. We’ll compare the next similar flagged moment." : "Practice a position below to set your baseline for future games."}</p> : <p className={`mt-1 text-xs ${TREND_STYLE[item.trend]}`}>
      Since practice, the average engine evaluation change is {cpChange > 0 ? `smaller by ${lossInPawns(cpChange)}` : cpChange < 0 ? `larger by ${lossInPawns(Math.abs(cpChange))}` : "about the same"} across {item.afterCount} later {item.afterCount === 1 ? "moment" : "moments"}.
    </p>}
    {item.afterCount > 0 && item.afterCount < 3 && <p className="mt-1 text-[11px] text-mute">Early read; more later moments can change the average.</p>}

    {worst.length > 0 && <ul className="mt-4 divide-y divide-line border-y border-line">
      {worst.map((entry) => <li key={`${entry.gameId}:${entry.ply}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
        <Button href={replayHref(entry)} className="shrink-0">Replay</Button>
        <span className="min-w-0 flex-1 text-xs text-ink/70">Move {Math.floor(entry.ply / 2) + 1} vs <span className="text-ink">{entry.opponentUsername}</span></span>
        <span className="text-xs tabular-nums text-gold-ink">Engine eval shift: {lossInPawns(entry.cpLoss)}</span>
      </li>)}
    </ul>}

    <div className="mt-4 flex flex-wrap gap-2">
      <Button href={evidenceHref(item)} size="md" variant="secondary">
        See all {item.beforeCount} moments <span aria-hidden="true" className="ml-2">→</span>
      </Button>
      {worstPosition && <Button href={drillHref(worstPosition)} size="md" variant="primary">
        Explore this {item.phase} <span aria-hidden="true" className="ml-2">→</span>
      </Button>}
    </div>
  </div>;
}

export default function PatternProgress({ items }: { items: PatternProgressDelta[] }) {
  const ranked = [...items].sort((a, b) => b.beforeAvgCp - a.beforeAvgCp);
  const [featured, ...secondary] = ranked;

  return <Card className="p-5 sm:p-6">
    <p className="text-[10px] uppercase tracking-[0.2em] text-mute">After spar practice</p>
    <h2 className="mt-2 text-lg font-medium">Practice follow-through</h2>
    <p className="mt-1 text-xs leading-5 text-mute">Revisit the games behind a recurring pattern, then practice from a position you recognize.</p>
    {featured ? <div className="mt-5">
      <Card as="article" className="border-l-2 border-l-gold/40">
        <PhaseEvidence item={featured} featured />
      </Card>
      {secondary.length > 0 && <div className="mt-3 divide-y divide-line border-t border-line">
        {secondary.map((item) => <details key={item.patternId} className="group py-3">
          <summary className="flex cursor-pointer list-none items-center gap-3 py-1 text-sm text-ink/70 outline-none marker:hidden hover:text-ink focus-visible:ring-2 focus-visible:ring-pos/50 [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className="text-mute transition group-open:rotate-90">›</span>
            <span className="flex-1">{phaseLabel(item.phase)}</span>
            <span className="text-xs tabular-nums text-mute">Average: {lossInPawns(item.beforeAvgCp)}</span>
          </summary>
          <div className="px-5 pb-3 pt-4"><PhaseEvidence item={item} /></div>
        </details>)}
      </div>}
    </div> : <Card variant="dashed" className="mt-5 flex flex-col items-center justify-center px-5 py-10 text-center">
      <p className="text-sm font-medium text-ink">Your map is taking shape.</p>
      <p className="mt-2 max-w-md text-xs leading-5 text-mute">When enough evaluated games reveal a recurring position, you can replay it here and explore another line.</p>
    </Card>}
  </Card>;
}
