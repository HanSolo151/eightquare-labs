import type { AntiSignature } from "@/lib/dashboard/getSignatureSignals";
import Card from "@/components/ui/Card";
import Eyebrow from "@/components/ui/Eyebrow";
import TextLink from "@/components/ui/TextLink";

const PHASE_LABELS: Record<string, string> = {
  opening: "the opening",
  middlegame: "the middlegame",
  endgame: "the endgame",
};

/**
 * The positive mirror: the phase where the player's moves most often match the
 * engine's first choice, above their own baseline. Renders nothing unless a
 * phase beats the overall rate by a real margin.
 */
export default function AntiSignatureCard({ data }: { data: AntiSignature | null }) {
  if (!data?.topPhase || data.overallAccuracyPct === null) return null;
  const lift = Math.round((data.topPhase.accuracyPct - data.overallAccuracyPct) * 10) / 10;
  return (
    <Card variant="default" className="border-l-[3px] border-l-baize p-5">
      <Eyebrow tone="positive">Your anti-signature</Eyebrow>
      <p className="mt-2 text-sm leading-6 text-ink">
        You find the engine&apos;s first choice <strong className="notation font-semibold">{data.topPhase.accuracyPct}%</strong> of the time in{" "}
        {PHASE_LABELS[data.topPhase.phase] ?? data.topPhase.phase} —{" "}
        <strong className="notation font-semibold text-baize">+{lift} pts</strong> above your {data.overallAccuracyPct}% overall average.
      </p>
      <p className="mt-2 text-[11px] leading-5 text-ink-3">
        Across {data.gameCount} evaluated games · {data.topPhase.comparablePlies} comparable {data.topPhase.phase} moves.
      </p>
      <TextLink href="/dashboard/games?view=all" className="mt-3 inline-flex">
        Browse the games behind this →
      </TextLink>
    </Card>
  );
}
