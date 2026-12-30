import Link from "next/link";
import type { ReactNode } from "react";

export type TextLinkTone = "gold" | "mute" | "ink";

const toneClass: Record<TextLinkTone, string> = {
  gold: "text-gold-ink hover:text-ink",
  mute: "text-mute hover:text-ink",
  ink: "text-ink/70 hover:text-ink",
};

/** Canonical inline text link — evidence links, "see all", back links. */
export default function TextLink({
  href,
  tone = "gold",
  size = "xs",
  children,
  className,
  ...props
}: {
  href: string;
  tone?: TextLinkTone;
  size?: "xs" | "sm";
  children: ReactNode;
  className?: string;
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "className" | "children">) {
  return (
    <Link
      href={href}
      className={["transition-colors", size === "sm" ? "text-sm" : "text-xs", toneClass[tone], className].filter(Boolean).join(" ")}
      {...props}
    >
      {children}
    </Link>
  );
}
