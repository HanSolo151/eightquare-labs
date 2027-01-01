"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface SubTabItem {
  href: string;
  label: string;
}

export interface SubTabGroup {
  label: string;
  items: readonly SubTabItem[];
}

function TabLink({ item, pathname }: { item: SubTabItem; pathname: string }) {
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
  return <Link href={item.href} aria-current={active ? "page" : undefined}
    className={`shrink-0 border-b-2 px-3.5 py-2.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-baize ${active ? "border-baize text-baize" : "border-transparent text-ink-3 hover:border-line-strong hover:text-ink"}`}>
    {item.label}
  </Link>;
}

export function SubTabs({ items, groups, ariaLabel, hideOnRoot = false, hideOnPaths = [], hideOnExactPaths = [], className = "" }: {
  items?: readonly SubTabItem[];
  groups?: readonly SubTabGroup[];
  ariaLabel: string;
  hideOnRoot?: boolean;
  hideOnPaths?: readonly string[];
  /** Exact-match hiding — for section roots like /dashboard/signature where
      children must keep the bar visible. */
  hideOnExactPaths?: readonly string[];
  className?: string;
}) {
  const pathname = usePathname();
  const flatItems = items ?? groups?.flatMap((group) => group.items) ?? [];
  if (hideOnRoot && pathname === flatItems[0]?.href) return null;
  if (hideOnPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return null;
  if (hideOnExactPaths.includes(pathname)) return null;

  return <nav aria-label={ariaLabel} className={`mb-6 border-b border-line scroll-x ${className}`}>
    {groups ? (
      <div className="flex min-w-max items-end gap-4">
        {groups.map((group, groupIndex) => (
          <div key={group.label} className="flex items-end gap-0.5">
            {groupIndex > 0 && <span aria-hidden="true" className="mx-1 mb-3 h-4 w-px bg-line-strong/50" />}
            <span className="pb-2.5 pl-1 pr-1.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-ink-3/80">{group.label}</span>
            {group.items.map((item) => <TabLink key={item.href} item={item} pathname={pathname} />)}
          </div>
        ))}
      </div>
    ) : (
      <div className="-mb-px flex min-w-max gap-1">
        {(items ?? []).map((item) => <TabLink key={item.href} item={item} pathname={pathname} />)}
      </div>
    )}
  </nav>;
}
