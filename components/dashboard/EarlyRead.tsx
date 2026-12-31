import Link from "next/link";

type ObservedFlag = { gameId: string; phase: string | null; cpLoss: number | null };

const PHASE_ORDER = ["opening", "middlegame", "endgame"] as const;

/** Where flagged moves cost the most, by phase. Reports only what is stored. */
export default function EarlyRead({ flags, evaluatedGames, totalGames, recentOnly = false }: {
  flags: ObservedFlag[];
  evaluatedGames: number;
  totalGames: number;
  /** Set when `flags` holds only the latest ones, so the caption does not claim more. */
  recentOnly?: boolean;
}) {
  const rows = PHASE_ORDER.map((phase) => {
    const matching = flags.filter((flag) => flag.phase === phase && flag.cpLoss !== null && Number.isFinite(flag.cpLoss));
    const average = matching.length ? matching.reduce((sum, flag) => sum + (flag.cpLoss ?? 0), 0) / matching.length / 100 : 0;
    return { phase, average, count: matching.length, games: new Set(matching.map((flag) => flag.gameId)).size };
  });
  const withFlags = rows.filter((row) => row.count > 0);
  const worst = [...withFlags].sort((a, b) => b.average - a.average)[0];
  const max = Math.max(...rows.map((row) => row.average), 0.01);

  return <section>
    <h2 className="text-lg font-semibold">{worst ? `Your ${worst.phase} mistakes cost the most` : "Where you lose ground"}</h2>
    {worst ? <>
      <dl className="mt-4 space-y-3">
        {rows.map((row) => <div key={row.phase} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-3 sm:grid-cols-[6.5rem_minmax(0,1fr)_auto]">
          <dt className="text-sm capitalize">{row.count ? <Link href={`/dashboard/games?phase=${row.phase}`} className="underline decoration-line-strong underline-offset-4 hover:decoration-current">{row.phase}</Link> : row.phase}</dt>
          <dd className="flex items-center gap-2">
            {row.count > 0 && <span className={`h-5 rounded-sm ${row === worst ? "bg-flag" : "bg-ink/25"}`} style={{ width: `${Math.max(3, row.average / max * 74)}%` }} />}
            <span className="notation text-sm">{row.count ? row.average.toFixed(1) : "None"}</span>
          </dd>
          <dd className="col-start-2 text-xs text-ink-3 sm:col-start-3 sm:text-right">{row.count ? `${row.count} ${row.count === 1 ? "move" : "moves"}, ${row.games} ${row.games === 1 ? "game" : "games"}` : ""}</dd>
        </div>)}
      </dl>
      <p className="mt-4 text-xs text-ink-3">
        Average pawns lost per flagged move, {recentOnly ? `from your latest ${flags.length} flagged moves` : `from ${evaluatedGames} analysed games of ${totalGames}`}.
        {worst.games < 3 ? " Still an early sign; a few more games could change it." : ""}
      </p>
    </> : <p className="mt-2 text-sm text-ink-2">
      {evaluatedGames > 0
        ? `No big evaluation drops in ${evaluatedGames} analysed ${evaluatedGames === 1 ? "game" : "games"}.`
        : totalGames > 0 ? `${totalGames} games are synced and waiting for analysis.` : "Sync your games to see which phase costs you most."}
    </p>}
  </section>;
}
