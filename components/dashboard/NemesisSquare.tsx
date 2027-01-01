import type { BiasData } from "@/lib/bias/getBiasData";
import Button from "@/components/ui/Button";

/** Highlights the busiest flagged destination square and links to its evidence. */
export default function NemesisSquare({ data }: { data: BiasData }) {
  if (!data.meetsThreshold) return null;

  const top = [...data.squares.blunderDensity]
    .sort((a, b) => b.flaggedCount - a.flaggedCount)[0];
  if (!top || top.flaggedCount < 3) return null;

  const totalFlags = data.squares.blunderDensity.reduce((sum, square) => sum + square.flaggedCount, 0);
  const share = totalFlags > 0 ? Math.round((top.flaggedCount / totalFlags) * 100) : 0;
  const gameCount = new Set(top.flaggedPositions.map((position) => position.gameId)).size;

  // Keep one replay link per game so repeated occurrences do not flood the card.
  const firstPositionByGame = new Map<string, { gameId: string; ply: number }>();
  for (const position of top.flaggedPositions) {
    if (!firstPositionByGame.has(position.gameId)) firstPositionByGame.set(position.gameId, position);
  }
  const evidence = [...firstPositionByGame.values()].slice(0, 6);

  return <section>
    <h2 className="text-lg font-semibold">Watch <span className="notation text-flag">{top.square}</span></h2>
    <p className="mt-1 max-w-2xl text-sm text-ink-2">
      {top.flaggedCount} of your flagged moves landed there, across {gameCount} {gameCount === 1 ? "game" : "games"}{share > 0 ? `. That is ${share}% of them` : ""}{top.avgCpLoss !== null ? `, at ${(top.avgCpLoss / 100).toFixed(1)} pawns each on average` : ""}.
    </p>
    <div className="mt-4 flex flex-wrap gap-2">
      {evidence.map((position) => <Button key={position.gameId} href={`/dashboard/games/${position.gameId}?ply=${position.ply}`}>Move {Math.floor(position.ply / 2) + 1}</Button>)}
      {gameCount > evidence.length && <Button href="/dashboard/signature/patterns" variant="ghost">See all {gameCount} games</Button>}
    </div>
  </section>;
}
