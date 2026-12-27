import type { HTMLAttributes, ReactNode } from "react";
import { radiusScale } from "@/lib/ui/tokens";

export type CardVariant = "default" | "muted" | "dashed";
type CardElement = "article" | "div" | "section" | "header" | "label" | "nav" | "ol" | "ul";

const variants: Record<CardVariant, string> = {
  default: "border border-white/10 bg-white/[0.04] backdrop-blur-md",
  muted: "border border-white/[0.08] bg-white/[0.02]",
  dashed: "border border-dashed border-white/[0.14]",
};

export default function Card({
  as: Element = "section",
  variant = "default",
  className,
  children,
  ...props
}: HTMLAttributes<HTMLElement> & {
  as?: CardElement;
  variant?: CardVariant;
  children?: ReactNode;
}) {
  return <Element
    {...props}
    className={[radiusScale.card, variants[variant], "p-4", className].filter(Boolean).join(" ")}
  >{children}</Element>;
}
