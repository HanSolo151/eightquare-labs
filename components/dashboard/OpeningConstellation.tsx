import type { OpeningRow } from "@/lib/openings/getOpeningsData";
import Card from "@/components/ui/Card";
import Eyebrow from "@/components/ui/Eyebrow";

const BADGE_COLOR: Record<OpeningRow["badge"], string> = {
  danger: "var(--neg)",
  shaky: "var(--gold)",
  safe: "var(--pos)",
};

const PLOT = { x: 8, y: 8, w: 84, h: 52 };

function pct(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

/**
 * The repertoire as a map: each opening is a node sized by games played,
 * positioned by capture rate (x, aggression proxy) and check rate
 * (y, forcing proxy), colored by the within-account danger badge.
 */
export default function OpeningConstellation({ openings }: { openings: OpeningRow[] }) {
  if (openings.length < 3) return null;

  const maxCapture = Math.max(...openings.map((opening) => opening.captureRate), 0.001);
  const maxCheck = Math.max(...openings.map((opening) => opening.checkRate), 0.001);
  const maxGames = Math.max(...openings.map((opening) => opening.gamesPlayed), 1);

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <Eyebrow>Your repertoire, mapped</Eyebrow>
          <p className="mt-1 text-xs leading-5 text-mute">
            Bigger nodes = more games · warmer colors = more flagged decisions. Click a node to open its games.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[10px] text-mute">
          <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full" style={{ background: "var(--pos)" }} /> Safe</span>
          <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full" style={{ background: "var(--gold)" }} /> Shaky</span>
          <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full" style={{ background: "var(--neg)" }} /> Danger</span>
        </div>
      </div>

      <svg viewBox="0 0 100 68" className="mt-4 w-full" role="img" aria-label="Opening constellation: capture rate vs check rate">
        {/* quadrant guides */}
        <line x1={PLOT.x + PLOT.w / 2} y1={PLOT.y} x2={PLOT.x + PLOT.w / 2} y2={PLOT.y + PLOT.h} stroke="var(--line)" strokeDasharray="2 3" opacity="0.5" />
        <line x1={PLOT.x} y1={PLOT.y + PLOT.h / 2} x2={PLOT.x + PLOT.w} y2={PLOT.y + PLOT.h / 2} stroke="var(--line)" strokeDasharray="2 3" opacity="0.5" />
        <text x={PLOT.x} y={66} fontSize="3" fill="var(--mute)">← fewer captures</text>
        <text x={PLOT.x + PLOT.w} y={66} fontSize="3" fill="var(--mute)" textAnchor="end">more captures →</text>
        <text x={PLOT.x - 1} y={PLOT.y + 2} fontSize="3" fill="var(--mute)" textAnchor="end">more checks ↑</text>
        <text x={PLOT.x - 1} y={PLOT.y + PLOT.h - 1} fontSize="3" fill="var(--mute)" textAnchor="end">fewer checks ↓</text>

        {openings.map((opening) => {
          const cx = PLOT.x + (opening.captureRate / maxCapture) * PLOT.w;
          const cy = PLOT.y + PLOT.h - (opening.checkRate / maxCheck) * PLOT.h;
          const r = 2.2 + Math.sqrt(opening.gamesPlayed / maxGames) * 5;
          const href = opening.eco
            ? `/dashboard/practice/openings/${encodeURIComponent(opening.eco)}`
            : "/dashboard/practice/openings";
          const label = `${opening.name} · ${opening.gamesPlayed} games · ${pct(opening.captureRate)} captures · ${pct(opening.checkRate)} checks · ${Math.round(opening.winRate * 100)}% wins · ${opening.badge}`;
          return (
            <a key={opening.eco ?? opening.name} href={href}>
              <title>{label}</title>
              <circle cx={cx} cy={cy} r={r} fill={BADGE_COLOR[opening.badge]} opacity="0.85" className="transition-opacity hover:opacity-100" />
            </a>
          );
        })}
      </svg>
      <p className="mt-1 text-[10px] leading-4 text-mute">
        X axis: share of your moves that are captures · Y axis: share that give check. Both measured from your own games in each opening.
      </p>
    </Card>
  );
}
