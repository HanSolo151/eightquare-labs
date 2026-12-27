import type { MostExpensiveMove as MostExpensiveMoveData } from "@/lib/dashboard/getSignatureSignals";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";

export default function MostExpensiveMove({ move }: { move: MostExpensiveMoveData | null }) {
  if (!move) return null;

  const date = move.playedAt
    ? new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(move.playedAt))
    : null;

  return (
    <Card className="p-5">
      <p className="text-[10px] uppercase tracking-[0.2em] text-neutral-500">Largest recorded engine evaluation change</p>
      <h2 className="mt-2 text-lg font-medium">
        {date ? `${date} · ` : ""}vs {move.opponentUsername}, move {move.moveNumber}
      </h2>
      <p className="mt-1 text-xs leading-5 text-neutral-400">
        <span className="font-mono text-amber-300">{move.san}</span> was followed by a {Math.round(move.cpLoss)} cp change, the largest recorded in your evaluated games. Explore the position to see why.
      </p>
      <Button href={`/dashboard/games/${move.gameId}?ply=${move.ply}`} variant="primary" className="mt-4">Replay this move →</Button>
    </Card>
  );
}
