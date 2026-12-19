import type { ReactNode } from "react";

export default function PageHeader({
  eyebrow,
  title,
  description,
  aside,
  className,
}: {
  eyebrow: ReactNode;
  title: ReactNode;
  description: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return <header className={["grid gap-4 border-b border-white/10 pb-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end", className].filter(Boolean).join(" ")}>
    <div className="min-w-0">
      <p className="text-xs uppercase tracking-[0.28em] text-emerald-300">{eyebrow}</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      <div className="mt-2 text-sm leading-6 text-neutral-400">{description}</div>
    </div>
    {aside && <div className="sm:justify-self-end">{aside}</div>}
  </header>;
}
