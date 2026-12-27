export default function ClaimCard({ claim, stat, context }: { claim: string; stat: string | number; context?: string }) {
  return <article className="border-l border-white/15 pl-4">
    <p className="font-mono text-4xl font-medium tabular-nums tracking-tight text-neutral-100 sm:text-5xl">{stat}</p>
    <p className="mt-2 text-[11px] uppercase tracking-[0.2em] text-neutral-500">{claim}</p>
    {context && <p className="mt-1.5 text-xs leading-5 text-neutral-600">{context}</p>}
  </article>;
}
