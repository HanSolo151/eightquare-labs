"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface SubTabItem {
  href: string;
  label: string;
}

export function SubTabs({ items, ariaLabel, hideOnRoot = false, hideOnPaths = [], className = "" }: { items: readonly SubTabItem[]; ariaLabel: string; hideOnRoot?: boolean; hideOnPaths?: readonly string[]; className?: string }) {
  const pathname = usePathname();
  if (hideOnRoot && pathname === items[0]?.href) return null;
  if (hideOnPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return null;

  return <nav aria-label={ariaLabel} className={`-mx-1 mb-6 overflow-x-auto px-1 ${className}`}>
    <div className="flex min-w-max gap-1.5">
      {items.map(({ href, label }, index) => {
        const active = pathname === href || (index > 0 && pathname.startsWith(`${href}/`));
        return <Link key={href} href={href} aria-current={active ? "page" : undefined}
          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 ${active ? "border-white/25 bg-white/10 text-white" : "border-transparent text-neutral-500 hover:border-white/10 hover:text-neutral-200"}`}>
          {label}
        </Link>;
      })}
    </div>
  </nav>;
}
