import Link from "next/link";
import type { ReactNode } from "react";

export default function SectionHead({ title, href, linkLabel, children }: { title: ReactNode; href?: string; linkLabel?: string; children?: ReactNode }) {
  return <div>
    <div className="flex items-baseline justify-between gap-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {href && <Link href={href} className="shrink-0 py-1.5 text-sm text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">{linkLabel}</Link>}
    </div>
    {children && <p className="mt-1 max-w-2xl text-sm text-ink-2">{children}</p>}
  </div>;
}
