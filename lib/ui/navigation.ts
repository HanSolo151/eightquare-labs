export interface NavItem { href: string; label: string; exact?: boolean }
export interface NavSection extends NavItem { icon: "home" | "games" | "practice" | "signature"; children?: readonly NavItem[] }

export const PRACTICE_NAV = [
  { href: "/dashboard/practice", label: "Queue", exact: true },
  { href: "/dashboard/practice/daily", label: "Daily puzzle" },
  { href: "/dashboard/practice/openings", label: "Openings" },
  { href: "/dashboard/practice/form", label: "Form" },
] as const satisfies readonly NavItem[];

export const SIGNATURE_NAV = [
  { href: "/dashboard/signature", label: "Overview", exact: true },
  { href: "/dashboard/signature/patterns", label: "Blind spots" },
  { href: "/dashboard/signature/rivalries", label: "Rivalries" },
  { href: "/dashboard/signature/records", label: "Records" },
  { href: "/dashboard/signature/style-match", label: "Style match" },
] as const satisfies readonly NavItem[];

export const PRIMARY_NAV: readonly NavSection[] = [
  { href: "/dashboard/home", label: "Home", icon: "home" },
  { href: "/dashboard/games", label: "Games", icon: "games" },
  { href: "/dashboard/practice", label: "Practice", icon: "practice", children: PRACTICE_NAV },
  { href: "/dashboard/signature", label: "Signature", icon: "signature", children: SIGNATURE_NAV },
];

export function isActivePath(item: NavItem, pathname: string): boolean {
  return pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`));
}
