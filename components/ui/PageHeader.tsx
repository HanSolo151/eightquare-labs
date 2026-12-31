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
  return <header className={["grid gap-4 border-b border-line pb-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end", className].filter(Boolean).join(" ")}>
    <div className="min-w-0">
      {eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-mute">{eyebrow}</p>}
      <h1 className="mt-2 font-display text-4xl font-medium tracking-tight text-ink sm:text-[2.75rem] sm:leading-[1.05]">{title}</h1>
      {description && <div className="mt-2 max-w-xl text-sm leading-6 text-mute">{description}</div>}
    </div>
    {aside && <div className="sm:justify-self-end">{aside}</div>}
  </header>;
}
