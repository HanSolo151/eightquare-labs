"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Button from "@/components/ui/Button";
import { BrandMark } from "@/components/Brand";
import type { UserProfileCache } from "@/lib/profile-cache-types";

const items = [
  { href: "/dashboard/home", label: "Today", icon: "home", group: "Play" },
  { href: "/dashboard/games", label: "Games", icon: "games", group: "Play" },
  { href: "/dashboard/practice", label: "Practice", icon: "practice", group: "Play" },
] as const;

const progressGroups = {
  study: { label: "Study", accent: "bg-baize" },
  history: { label: "History", accent: "bg-steel" },
  matchups: { label: "Matchups", accent: "bg-plum" },
} as const;

const progressChildren = [
  { href: "/dashboard/signature", label: "Overview", group: null },
  { href: "/dashboard/signature/render", label: "Signature game", group: "study" },
  { href: "/dashboard/signature/patterns", label: "Patterns", group: "study" },
  { href: "/dashboard/signature/trends", label: "Game trends", group: "study" },
  { href: "/dashboard/practice/openings", label: "Opening paths", group: "study" },
  { href: "/dashboard/signature/timeline", label: "Timeline", group: "history" },
  { href: "/dashboard/signature/records", label: "Personal records", group: "history" },
  { href: "/dashboard/signature/rivalries", label: "Rivalries", group: "matchups" },
  { href: "/dashboard/signature/style-match", label: "Style Match", group: "matchups" },
] as const;

const mobileItems = [...items, { href: "/dashboard/signature", label: "Progress", icon: "signature" as const, group: "Study" as const }];

function isActive(href: string, pathname: string): boolean {
  if (href === "/dashboard/home") return pathname === href;
  if (href === "/dashboard/signature") return pathname === href || pathname.startsWith("/dashboard/signature/");
  if (href === "/dashboard/practice") return pathname.startsWith(href);
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isChildActive(href: string, pathname: string): boolean {
  return href === "/dashboard/signature" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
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

function RailIcon({ name }: { name: keyof typeof icons }) {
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
  const [profile, setProfile] = useState<UserProfileCache | null>(null);

  const progressActive = hydratedPathname === "/dashboard/signature" || hydratedPathname.startsWith("/dashboard/signature/") || hydratedPathname.startsWith("/dashboard/practice/openings");

  useEffect(() => {
    let active = true;
    void fetch("/api/profile-cache", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((value: UserProfileCache | null) => {
        if (active && value && typeof value.userId === "string") setProfile(value);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const flaggedCount = profile?.flaggedMoments.length ?? 0;

  return <>
    <aside aria-label="Primary navigation" className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-sheet/95 transition-[width] duration-200 md:flex ${expanded ? "w-56" : "w-16"}`}>
      <div className={`flex h-16 shrink-0 items-center border-b border-line ${expanded ? "px-4" : "justify-center px-2"}`}>
        <Link href="/dashboard/home" aria-label="EightSquare home" className="flex items-center overflow-hidden rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-baize">
          {expanded ? (
            <BrandMark className="h-8 w-[166px]" />
          ) : (
            <span className="grid h-8 w-8 grid-cols-2 grid-rows-2 overflow-hidden rounded-md border border-line-strong" aria-hidden="true">
              <span className="bg-baize" />
              <span className="bg-paper" />
              <span className="bg-paper" />
              <span className="bg-baize" />
            </span>
          )}
        </Link>
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2.5 py-4" aria-label="Dashboard">
        <div>
          {expanded && (
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-3/80">
              Play
            </p>
          )}
          <div className="flex flex-col gap-0.5">
            {items.map(({ href, label, icon }) => {
              const active = isActive(href, hydratedPathname);
              return <Link key={href} href={href} aria-label={label} aria-current={active ? "page" : undefined} title={!expanded ? label : undefined}
                className={`group relative flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${active ? "bg-baize-wash text-baize shadow-[inset_3px_0_0_var(--baize)]" : "text-ink-2 hover:bg-well/80 hover:text-ink"} ${expanded ? "justify-start" : "justify-center"}`}>
                <RailIcon name={icon} />
                {expanded && <span>{label}</span>}
                {!expanded && <span className="pointer-events-none absolute left-full z-50 ml-2 whitespace-nowrap rounded-lg border border-line bg-sheet px-2.5 py-1.5 text-xs text-ink opacity-0 shadow-card transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">{label}</span>}
              </Link>;
            })}
          </div>
        </div>

        <div className="mt-4 border-t border-line pt-4">
          {expanded ? (
            <div className="flex flex-col gap-0.5">
              {progressChildren.map(({ href, label, group }, index) => {
                const active = isChildActive(href, hydratedPathname);
                const prevGroup = index > 0 ? progressChildren[index - 1].group : undefined;
                const showGroupLabel = group !== null && group !== prevGroup;
                return (
                  <div key={href} className="flex flex-col">
                    {showGroupLabel && (
                      <span className={`px-3 pb-0.5 pt-2 text-[9px] font-semibold uppercase tracking-[0.16em] ${group === "study" ? "text-baize" : group === "history" ? "text-steel" : "text-plum"}`}>
                        {progressGroups[group].label}
                      </span>
                    )}
                    <Link href={href} aria-current={active ? "page" : undefined}
                      className={`flex min-h-9 items-center rounded-lg px-3 text-[13px] font-medium transition-colors ${active ? "bg-baize-wash text-baize shadow-[inset_3px_0_0_var(--baize)]" : "text-ink-3 hover:bg-well/80 hover:text-ink"}`}>
                      {label}
                    </Link>
                  </div>
                );
              })}
            </div>
          ) : (
            <Link href="/dashboard/signature" aria-label="Progress" aria-current={progressActive ? "page" : undefined} title="Progress"
              className={`group relative flex min-h-10 w-full items-center justify-center rounded-lg transition-colors ${progressActive ? "bg-baize-wash text-baize shadow-[inset_3px_0_0_var(--baize)]" : "text-ink-2 hover:bg-well/80 hover:text-ink"}`}>
              <RailIcon name="signature" />
              <span className="pointer-events-none absolute left-full z-50 ml-2 whitespace-nowrap rounded-lg border border-line bg-sheet px-2.5 py-1.5 text-xs text-ink opacity-0 shadow-card transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Progress</span>
            </Link>
          )}
        </div>
      </nav>

      {profile && flaggedCount > 0 && <Link href="/dashboard/signature/patterns" aria-label={expanded ? undefined : `Nemesis square ${profile.nemesisSquare ?? ""}, ${flaggedCount} flagged moves`} title={expanded ? undefined : `${flaggedCount} flagged moves`} className={`mx-2.5 mb-2.5 flex shrink-0 items-center gap-2.5 rounded-lg border border-flag/25 bg-flag-wash/60 px-3 py-2.5 text-left transition-colors hover:border-flag/45 ${expanded ? "" : "justify-center px-0"}`}>
        {expanded ? <>
          <span className="h-2 w-2 shrink-0 rounded-full bg-flag" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-flag/90">{profile.nemesisSquare ? <>Nemesis · <span className="notation text-ink">{profile.nemesisSquare}</span></> : "Flagged moves"}</span>
            <span className="notation mt-0.5 block text-sm text-ink">{flaggedCount} <span className="font-sans text-xs font-normal text-ink-2">{flaggedCount === 1 ? "flag to review" : "flags to review"}</span></span>
          </span>
          {profile.pendingNewGamesCount > 0 && <span className="size-1.5 shrink-0 rounded-full bg-baize" aria-label="New games to sync" />}
        </> : <span className="notation text-xs font-semibold text-flag">{flaggedCount}</span>}
      </Link>}

      <div className="border-t border-line p-2">
        <Button type="button" variant="ghost" aria-label={expanded ? "Collapse navigation" : "Expand navigation"} aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}
          className="w-full !min-h-9 !justify-center !border-0 text-xs text-ink-3">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="h-4 w-4 shrink-0"><path d={expanded ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} /></svg>
          {expanded && <span>Collapse</span>}
        </Button>
      </div>
    </aside>

    <nav aria-label="Primary navigation" className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-4 border-t border-line bg-sheet/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.18)] backdrop-blur md:hidden">
      {mobileItems.map(({ href, label, icon }) => {
        const active = isMobileActive(href, hydratedPathname);
        return <Link key={href} href={href} aria-current={active ? "page" : undefined}
          className={`flex min-h-16 flex-col items-center justify-center gap-1 border-t-2 text-[11px] font-medium ${active ? "border-baize text-baize" : "border-transparent text-mute"}`}>
          <RailIcon name={icon} />
          <span>{label}</span>
        </Link>;
      })}
    </nav>
  </>;
}
