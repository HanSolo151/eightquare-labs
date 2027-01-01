import Card from "@/components/ui/Card";
import Eyebrow from "@/components/ui/Eyebrow";

/**
 * Cumulative score percentage against one opponent, oldest to newest.
 * Server-rendered SVG — no interactivity needed.
 */
export default function HeadToHeadArc({
  arc,
  recentForm,
  totalGames,
}: {
  arc: number[];
  recentForm: { wins: number; losses: number; draws: number };
  totalGames: number;
}) {
  if (arc.length < 2) return null;
  const W = 100;
  const H = 28;
  const pad = 2;
  const points = arc.map((value, index) => {
    const x = arc.length === 1 ? 0 : pad + (index / (arc.length - 1)) * (W - pad * 2);
    const y = pad + (1 - value / 100) * (H - pad * 2);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(" ");
  const last = arc[arc.length - 1]!;
  const recentPlayed = recentForm.wins + recentForm.losses + recentForm.draws;

  return (
    <Card variant="muted" className="p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Eyebrow>The arc vs. this opponent</Eyebrow>
        <p className="text-xs text-mute">
          {recentPlayed > 0 && `Last ${recentPlayed}: ${recentForm.wins}W ${recentForm.losses}L ${recentForm.draws}D · `}
          career score {last}%
        </p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-3 h-16 w-full" role="img" aria-label={`Cumulative score percentage across ${totalGames} games`}>
        <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="var(--line)" strokeDasharray="3 4" />
        <polyline points={points} fill="none" stroke="var(--gold)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <p className="mt-1 text-[10px] text-mute">Cumulative score after each game, oldest to newest. {totalGames} games total.</p>
    </Card>
  );
}
