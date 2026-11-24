import type { HTMLAttributes, ReactNode } from "react";
import { radiusScale, semanticColors, type SemanticColor } from "@/lib/ui/tokens";

export type PillVariant = SemanticColor | "neutral";

const variants: Record<PillVariant, string> = {
  primary: `${semanticColors.primary.border} ${semanticColors.primary.background} ${semanticColors.primary.text}`,
  positive: `${semanticColors.positive.border} ${semanticColors.positive.background} ${semanticColors.positive.text}`,
  negative: `${semanticColors.negative.border} ${semanticColors.negative.background} ${semanticColors.negative.text}`,
  info: `${semanticColors.info.border} ${semanticColors.info.background} ${semanticColors.info.text}`,
  accentSecondary: `${semanticColors.accentSecondary.border} ${semanticColors.accentSecondary.background} ${semanticColors.accentSecondary.text}`,
  neutral: "border-white/10 bg-white/[0.04] text-neutral-300",
};

export default function Pill({
  children,
  variant = "neutral",
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { children?: ReactNode; variant?: PillVariant }) {
  const color = variants[variant];
  return <span
    {...props}
    className={[
      "inline-flex items-center gap-1.5 border px-2.5 py-1 text-[10px] leading-4",
      radiusScale.pill,
      color,
      className,
    ].filter(Boolean).join(" ")}
  >{children}</span>;
}
