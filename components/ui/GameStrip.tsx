import { evalShare } from "@/lib/ui/evalCurve";

export interface StripFlag { ply: number; severity: string }

export const SEVERITY_VAR: Record<string, string> = { high: "var(--flag)", medium: "var(--warn)", low: "var(--steel)" };

/**
 * One game as a strip: the balance of the position, with a clock flag
 * standing on every flagged move. Above the middle line is good for you.
 */
export default function GameStrip({ curve, moveCount, flags, className }: {
  curve: readonly (number | null)[] | null;
  moveCount: number;
  flags: readonly StripFlag[];
  className?: string;
}) {
  const x = (position: number) => moveCount ? (position / moveCount) * 100 : 0;
  const points = (curve ?? []).flatMap((cp, position) => cp === null ? [] : [`${x(position).toFixed(2)},${((1 - evalShare(cp)) * 100).toFixed(2)}`]);
  const first = points[0]?.split(",")[0];
  const last = points[points.length - 1]?.split(",")[0];

  return <div aria-hidden="true" className={["relative", className].filter(Boolean).join(" ")}>
    <div className="absolute inset-x-0 bottom-0 top-2 overflow-hidden rounded-sm bg-well">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
        {points.length > 1 && <polygon points={`${first},100 ${points.join(" ")} ${last},100`} fill="var(--ink)" opacity="0.2" />}
        <line x1="0" x2="100" y1="50" y2="50" stroke="var(--ink)" strokeOpacity="0.28" vectorEffect="non-scaling-stroke" />
        {points.length > 1 && <polyline points={points.join(" ")} fill="none" stroke="var(--ink-2)" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />}
      </svg>
    </div>
    {flags.map((flag) => <span key={flag.ply} className="absolute inset-y-0 w-0" style={{ left: `${x(flag.ply)}%`, color: SEVERITY_VAR[flag.severity] ?? "var(--ink-3)" }}>
      <span className="absolute inset-y-0 left-0 w-[1.5px] bg-current" />
      <span className="absolute left-0 top-0 h-2 w-2.5 bg-current [clip-path:polygon(0_0,100%_50%,0_100%)]" />
    </span>)}
  </div>;
}
