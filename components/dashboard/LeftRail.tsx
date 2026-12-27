"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Button from "@/components/ui/Button";

const items = [
  { href: "/dashboard/home", label: "Home", icon: "home" },
  { href: "/dashboard/practice", label: "Play", icon: "practice" },
  { href: "/dashboard/games", label: "Games", icon: "games" },
  { href: "/dashboard/signature", label: "Progress", icon: "signature" },
  { href: "/dashboard/signature/patterns", label: "Patterns", icon: "patterns" },
  { href: "/dashboard/signature/records", label: "Personal records", icon: "records" },
  { href: "/dashboard/signature/rivalries", label: "Rivalries", icon: "rivalries" },
  { href: "/dashboard/signature/style-match", label: "Style Match", icon: "style" },
  { href: "/dashboard/practice/openings", label: "Opening paths", icon: "openings" },
  { href: "/dashboard/signature/trends", label: "Game trends", icon: "trends" },
] as const;

const mobileItems = items.slice(0, 4);

function isActive(href: string, pathname: string): boolean {
  if (href === "/dashboard/home" || href === "/dashboard/signature") return pathname === href;
  if (href === "/dashboard/practice") return pathname.startsWith(href) && !pathname.startsWith("/dashboard/practice/openings");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isMobileActive(href: string, pathname: string): boolean {
  return href === "/dashboard/practice" ? pathname.startsWith(href) : isActive(href, pathname);
}

const glyphs = {
  home: "♔",
  games: "♖",
  signature: "♕",
  practice: "♙",
  patterns: "♘",
  records: "♖",
  rivalries: "♕",
  style: "♗",
  openings: "♙",
  trends: "↗",
} as const;

function RailIcon({ name }: { name: (typeof items)[number]["icon"] }) {
  return <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center text-lg leading-none">{glyphs[name]}</span>;
}

// Keep route-dependent active states identical through SSR and hydration.
function subscribeToNothing() {
  return () => {};
}

export function LeftRail() {
  const pathname = usePathname();
  const hydratedPathname = useSyncExternalStore(subscribeToNothing, () => pathname, () => "");
  const [expanded, setExpanded] = useState(true);

  return <>
    <aside aria-label="Primary navigation" className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-white/[0.08] bg-[#0b0b0d]/90 py-5 transition-[width] duration-200 md:flex ${expanded ? "w-52" : "w-16"}`}>
      <nav className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-2.5" aria-label="Dashboard">
        {items.map(({ href, label, icon }) => {
          const active = isActive(href, hydratedPathname);
          return <Link key={href} href={href} aria-label={label} aria-current={active ? "page" : undefined} title={!expanded ? label : undefined}
            className={`group relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm transition-colors ${href === "/dashboard/signature" ? "mt-2 border-t border-white/10 pt-2" : ""} ${active ? "bg-white/[0.08] text-white shadow-[inset_2px_0_0_#f5c842]" : "text-neutral-500 hover:bg-white/[0.04] hover:text-neutral-100"} ${expanded ? "justify-start" : "justify-center"}`}>
            <RailIcon name={icon} />
            {expanded && <span>{label}</span>}
            {!expanded && <span className="pointer-events-none absolute left-full z-50 ml-2 whitespace-nowrap rounded-lg border border-white/10 bg-[#171719] px-2.5 py-1.5 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">{label}</span>}
          </Link>;
        })}

      </nav>
      <Button type="button" variant="ghost" aria-label={expanded ? "Collapse navigation" : "Expand navigation"} aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}
        className="mx-2 !min-h-11 !justify-center !border-0 text-neutral-500">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="h-5 w-5 shrink-0"><path d={expanded ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} /></svg>
        {expanded && <span className="text-sm">Collapse</span>}
      </Button>
    </aside>

    <nav aria-label="Primary navigation" className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-4 border-t border-white/10 bg-[#0b0b0d]/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.24)] backdrop-blur md:hidden">
      {mobileItems.map(({ href, label, icon }) => {
        const active = isMobileActive(href, hydratedPathname);
        return <Link key={href} href={href} aria-current={active ? "page" : undefined}
          className={`flex min-h-16 flex-col items-center justify-center gap-1 border-t-2 text-[11px] ${active ? "border-amber-300 text-amber-200" : "border-transparent text-neutral-500"}`}>
          <RailIcon name={icon} />
          <span>{label}</span>
        </Link>;
      })}
    </nav>
  </>;
}
