import type { BlunderHourStats } from "@/lib/dashboard/getSignatureSignals";
import Card from "@/components/ui/Card";

function formatUtcHour(hour: number): string {
  return `${hour.toString().padStart(2, "0")}:00 UTC`;
}

export default function BlunderHour({ data }: { data: BlunderHourStats }) {
  if (!data.worstHour || !data.bestHour || data.worstHour.hour === data.bestHour.hour) return null;

  return (
    <Card className="border-l-2 border-l-amber-300/50 p-5">
      <p className="text-[10px] uppercase tracking-[0.2em] text-neutral-500">Playtime patterns</p>
      <h2 className="mt-2 text-lg font-medium">More engine review markers appear around {formatUtcHour(data.worstHour.hour)}</h2>
      <p className="mt-1 text-xs leading-5 text-neutral-400">
        {data.worstHour.flagsPerGame.toFixed(1)} flagged moves per game in that hour, vs. {data.bestHour.flagsPerGame.toFixed(1)} around {formatUtcHour(data.bestHour.hour)} — both measured in UTC. Each hour shown has at least five games.
      </p>
    </Card>
  );
}
