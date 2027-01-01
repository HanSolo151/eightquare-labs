import type { HTMLAttributes, ReactNode } from "react";
import { radiusScale } from "@/lib/ui/tokens";

export type CardVariant = "default" | "muted" | "well" | "accent" | "dashed";
type CardElement = "article" | "div" | "section" | "header" | "label" | "nav" | "ol" | "ul";

const variants: Record<CardVariant, string> = {
  default: "border border-line bg-sheet shadow-card",
  muted: "border border-line bg-sheet/80",
  well: "border border-line bg-well/70",
  accent: "border border-baize/30 bg-baize-felt shadow-card",
  dashed: "border border-dashed border-line-strong bg-sheet/40",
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
