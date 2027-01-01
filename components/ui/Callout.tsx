import type { ReactNode } from "react";
import { radiusScale, semanticColors, type SemanticColor } from "@/lib/ui/tokens";

export type CalloutTone = SemanticColor;

const accentClass: Record<CalloutTone, string> = {
  primary: "border-l-gold/50",
  positive: "border-l-pos/50",
  negative: "border-l-neg/50",
  info: "border-l-info/50",
  accentSecondary: "border-l-accent2/50",
};

const labelClass: Record<CalloutTone, string> = {
  primary: semanticColors.primary.text,
  positive: semanticColors.positive.text,
  negative: semanticColors.negative.text,
  info: semanticColors.info.text,
  accentSecondary: semanticColors.accentSecondary.text,
};

/**
 * Single-line semantic banner — a colored lead label followed by supporting
 * text and optional links. The one way page-level notices should look.
 */
export default function Callout({
  tone = "info",
  label,
  children,
  className,
  role,
}: {
  tone?: CalloutTone;
  label: ReactNode;
  children?: ReactNode;
  className?: string;
  role?: string;
}) {
  return (
    <div role={role} className={[radiusScale.card, "border border-line border-l-2 bg-card p-4", accentClass[tone], className].filter(Boolean).join(" ")}>
      <p className="text-xs leading-5 text-mute">
        <span className={["font-medium", labelClass[tone]].join(" ")}>{label}</span>
        {children ? <> {children}</> : null}
      </p>
    </div>
  );
}
