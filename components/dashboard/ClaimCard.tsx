export default function ClaimCard({ claim, stat, context }: { claim: string; stat: string | number; context?: string }) {
  return <article className="border-l border-line-strong pl-4">
    <p className="font-mono text-4xl font-medium tabular-nums tracking-tight text-ink sm:text-5xl">{stat}</p>
    <p className="mt-2 text-[11px] uppercase tracking-[0.2em] text-mute">{claim}</p>
    {context && <p className="mt-1.5 text-xs leading-5 text-mute">{context}</p>}
  </article>;
}
