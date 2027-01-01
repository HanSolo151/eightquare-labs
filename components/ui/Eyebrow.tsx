import type { ReactNode } from "react";
import { semanticColors, type SemanticColor } from "@/lib/ui/tokens";

export type EyebrowTone = SemanticColor | "mute";

const toneClass: Record<EyebrowTone, string> = {
  mute: "text-mute",
  primary: semanticColors.primary.text,
  positive: semanticColors.positive.text,
  negative: semanticColors.negative.text,
  info: semanticColors.info.text,
  accentSecondary: semanticColors.accentSecondary.text,
};

/** Canonical in-card eyebrow — the small caps label above a section title. */
export default function Eyebrow({
  children,
  tone = "mute",
  className,
}: {
  children: ReactNode;
  tone?: EyebrowTone;
  className?: string;
}) {
  return (
    <p className={["text-[10px] font-medium uppercase tracking-[0.2em]", toneClass[tone], className].filter(Boolean).join(" ")}>
      {children}
    </p>
  );
}
