import type { ReactNode } from "react";

export default function PageHeader({
  eyebrow,
  title,
  description,
  aside,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return <header className={["grid gap-4 border-b border-line pb-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end", className].filter(Boolean).join(" ")}>
    <div className="min-w-0">
      {eyebrow && <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-baize"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-baize" />{eyebrow}</p>}
      <h1 className="title mt-1.5 text-ink">{title}</h1>
      {description && <div className="mt-2 max-w-2xl text-sm leading-6 text-ink-2">{description}</div>}
    </div>
    {aside && <div className="sm:justify-self-end">{aside}</div>}
  </header>;
}
