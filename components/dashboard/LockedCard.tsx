import Card from "@/components/ui/Card";
import Pill from "@/components/ui/Pill";

export default function LockedCard({ current, total, label }: { current: number; total: number; label: string }) {
  const safeTotal = Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0;
  const safeCurrent = Number.isFinite(current) ? Math.max(0, Math.min(safeTotal, Math.floor(current))) : 0;
  const barWidth = 10;
  const filled = safeTotal > 0 ? Math.round((safeCurrent / safeTotal) * barWidth) : 0;
  const progress = `${"▓".repeat(filled)}${"░".repeat(barWidth - filled)}`;

  return <Card className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
    <span className="text-neutral-300">{label}</span>
    <span className="flex items-center gap-3">
      <span aria-hidden="true" className="font-mono tracking-widest text-neutral-500">{progress}</span>
      <Pill variant={safeTotal > 0 && safeCurrent >= safeTotal ? "positive" : "neutral"}>{safeCurrent}/{safeTotal}</Pill>
      <span className="sr-only" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={safeTotal} aria-valuenow={safeCurrent} />
    </span>
  </Card>;
}
