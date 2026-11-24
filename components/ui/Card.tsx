import type { HTMLAttributes, ReactNode } from "react";
import { radiusScale } from "@/lib/ui/tokens";

export type CardVariant = "default" | "muted" | "dashed";
type CardElement = "article" | "div" | "section" | "header" | "label" | "nav" | "ol" | "ul";

const variants: Record<CardVariant, string> = {
  default: "border border-white/[0.14] bg-white/[0.045] shadow-[0_12px_32px_rgba(0,0,0,0.14)]",
  muted: "border border-white/[0.12] bg-black/40",
  dashed: "border border-dashed border-white/[0.16] bg-white/[0.015]",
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
