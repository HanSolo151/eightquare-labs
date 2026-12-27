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
  return <header className={["grid gap-3 border-b border-white/10 pb-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end", className].filter(Boolean).join(" ")}>
    <div className="min-w-0">
      <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.24em] text-neutral-500"><span aria-hidden="true" className="text-sm text-amber-300/80">♞</span>{eyebrow}</p>
      <h1 className="mt-2 font-sans text-3xl font-medium tracking-tight text-neutral-50 sm:text-4xl">{title}</h1>
      <div className="mt-2 max-w-2xl text-sm leading-6 text-neutral-400 sm:text-[15px]">{description}</div>
    </div>
    {aside && <div className="sm:justify-self-end">{aside}</div>}
  </header>;
}
