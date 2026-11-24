import Card from "@/components/ui/Card";

export default function ClaimCard({ claim, stat, context }: { claim: string; stat: string | number; context?: string }) {
  return <Card as="article" className="border-l-2 border-l-amber-300/40 bg-black/30 p-4">
    <p className="font-mono text-2xl tabular-nums text-neutral-100">{stat}</p>
    <p className="mt-1 text-sm leading-6 text-neutral-200">{claim}</p>
    {context && <p className="mt-1 text-xs leading-5 text-neutral-500">{context}</p>}
  </Card>;
}
