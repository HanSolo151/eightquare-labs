import type { WhatChanged } from "@/lib/dashboard/getSignatureSignals";
import Card from "@/components/ui/Card";
import Eyebrow from "@/components/ui/Eyebrow";
import TextLink from "@/components/ui/TextLink";

/**
 * Fires only when a flag type disappears between the two most recent windows
 * of games — evidence that a pattern actually broke, not a streak.
 */
export default function WhatChangedCard({ data }: { data: WhatChanged | null }) {
  if (!data) return null;
  return (
    <Card className="border-pos/25 bg-pos/[0.04] p-5">
      <Eyebrow tone="positive">What changed</Eyebrow>
      <p className="mt-2 text-sm leading-6 text-ink">
        No {data.label} in your last {data.windowGames} games — down from {data.priorCount} across the {data.windowGames} before that.
      </p>
      <TextLink href="/dashboard/signature/trends" className="mt-3 inline-flex">
        See how your form is trending →
      </TextLink>
    </Card>
  );
}
