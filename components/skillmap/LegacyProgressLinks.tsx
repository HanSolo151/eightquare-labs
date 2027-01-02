import Link from "next/link";
import Card from "@/components/ui/Card";

const links = [
  ["/dashboard/signature", "Progress overview"],
  ["/dashboard/signature/render", "Signature game"],
  ["/dashboard/signature/patterns", "Patterns"],
  ["/dashboard/signature/heatmap", "Square heatmap"],
  ["/dashboard/signature/trends", "Game trends"],
  ["/dashboard/practice/openings", "Opening paths"],
  ["/dashboard/signature/timeline", "Timeline"],
  ["/dashboard/signature/records", "Personal records"],
  ["/dashboard/signature/rivalries", "Rivalries"],
  ["/dashboard/signature/style-match", "Style Match"],
] as const;

export default function LegacyProgressLinks() {
  return <Card>
    <h2 className="text-sm font-semibold text-ink">More progress views</h2>
    <nav aria-label="Progress tools" className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
      {links.map(([href, label]) => <Link key={href} href={href} className="text-xs text-baize hover:text-ink">{label} →</Link>)}
    </nav>
  </Card>;
}
