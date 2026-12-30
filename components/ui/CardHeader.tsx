import type { ReactNode } from "react";
import Eyebrow, { type EyebrowTone } from "@/components/ui/Eyebrow";

/** Canonical card section header: eyebrow + title + optional supporting line. */
export default function CardHeader({
  eyebrow,
  title,
  detail,
  tone,
  className,
}: {
  eyebrow: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  tone?: EyebrowTone;
  className?: string;
}) {
  return (
    <div className={className}>
      <Eyebrow tone={tone}>{eyebrow}</Eyebrow>
      <h2 className="mt-2 text-lg font-medium text-ink">{title}</h2>
      {detail && <div className="mt-1 text-xs leading-5 text-mute">{detail}</div>}
    </div>
  );
}
