"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Button from "@/components/ui/Button";

const items = [
  { href: "/dashboard/home", label: "Today", icon: "home" },
  { href: "/dashboard/games", label: "Games", icon: "games" },
  { href: "/dashboard/practice", label: "Practice", icon: "practice" },
  { href: "/dashboard/signature", label: "Progress", icon: "signature" },
] as const;

function isActive(href: string, pathname: string): boolean {
  if (href === "/dashboard/home") return pathname === href;
  if (href === "/dashboard/signature") return pathname === href || pathname.startsWith("/dashboard/signature/");
  if (href === "/dashboard/practice") return pathname.startsWith(href);
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isMobileActive(href: string, pathname: string): boolean {
  return isActive(href, pathname);
}

const icons = {
  home: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </>
  ),
  games: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="1" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1" />
    </>
  ),
  signature: (
    <>
      <path d="M3 17l5.5-5.5 3.5 3.5L21 7" />
      <path d="M15 7h6v6" />
    </>
  ),
  practice: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
} as const;

function RailIcon({ name }: { name: (typeof items)[number]["icon"] }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0">
      {icons[name]}
    </svg>
  );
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
    <aside aria-label="Primary navigation" className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-paper/90 py-5 transition-[width] duration-200 md:flex ${expanded ? "w-52" : "w-16"}`}>
      <nav className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-2.5" aria-label="Dashboard">
        {items.map(({ href, label, icon }) => {
          const active = isActive(href, hydratedPathname);
          return <Link key={href} href={href} aria-label={label} aria-current={active ? "page" : undefined} title={!expanded ? label : undefined}
            className={`group relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm transition-colors ${href === "/dashboard/signature" ? "mt-2 border-t border-line pt-2" : ""} ${active ? "bg-panel text-ink shadow-[inset_2px_0_0_var(--gold)]" : "text-mute hover:bg-card hover:text-ink"} ${expanded ? "justify-start" : "justify-center"}`}>
            <RailIcon name={icon} />
            {expanded && <span>{label}</span>}
            {!expanded && <span className="pointer-events-none absolute left-full z-50 ml-2 whitespace-nowrap rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs text-ink opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">{label}</span>}
          </Link>;
        })}

      </nav>
      <Button type="button" variant="ghost" aria-label={expanded ? "Collapse navigation" : "Expand navigation"} aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}
        className="mx-2 !min-h-11 !justify-center !border-0 text-mute">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="h-5 w-5 shrink-0"><path d={expanded ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} /></svg>
        {expanded && <span className="text-sm">Collapse</span>}
      </Button>
    </aside>

    <nav aria-label="Primary navigation" className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-4 border-t border-line bg-paper/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.24)] backdrop-blur md:hidden">
      {items.map(({ href, label, icon }) => {
        const active = isMobileActive(href, hydratedPathname);
        return <Link key={href} href={href} aria-current={active ? "page" : undefined}
          className={`flex min-h-16 flex-col items-center justify-center gap-1 border-t-2 text-[11px] ${active ? "border-gold text-gold-ink" : "border-transparent text-mute"}`}>
          <RailIcon name={icon} />
          <span>{label}</span>
        </Link>;
      })}
    </nav>
  </>;
}
