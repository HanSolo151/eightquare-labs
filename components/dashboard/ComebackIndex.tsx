import type { ComebackIndex as ComebackIndexData } from "@/lib/dashboard/getSignatureSignals";
import Card from "@/components/ui/Card";
import Eyebrow from "@/components/ui/Eyebrow";
import TextLink from "@/components/ui/TextLink";

export default function ComebackIndex({ data }: { data: ComebackIndexData }) {
  if (data.evaluatedWinCount === 0 || data.comebackWinCount === 0) return null;
  const pct = Math.round(data.comebackShare * 100);

  return (
    <Card className="border-l-2 border-l-pos/50 p-5">
      <Eyebrow tone="positive">Comeback index</Eyebrow>
      <h2 className="mt-2 text-lg font-medium">{pct}% of your evaluated wins were comebacks</h2>
      <p className="mt-1 text-xs leading-5 text-mute">
        {data.comebackWinCount} of {data.evaluatedWinCount} evaluated wins recovered after falling to −2.0 pawns or facing a forced mate. Evaluation is available for {data.evaluatedWinCount} of {data.totalWinCount} wins; this is a personal statistic, not a rating-band comparison.
      </p>
      <TextLink href="/dashboard/signature/trends" className="mt-3 inline-flex">See how your form is trending →</TextLink>
    </Card>
  );
}
