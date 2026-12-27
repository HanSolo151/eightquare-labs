import type { ReactNode } from "react";
import { SubTabs } from "@/components/dashboard/SubTabs";
import PageTransition from "@/components/dashboard/PageTransition";

const practiceTabs = [
  { href: "/dashboard/practice", label: "Positions" },
  { href: "/dashboard/practice/daily", label: "Daily puzzle" },
] as const;

export default function PracticeLayout({ children }: { children: ReactNode }) {
  return <>
    <SubTabs items={practiceTabs} ariaLabel="Play options" hideOnPaths={["/dashboard/practice/openings"]} />
    <PageTransition>{children}</PageTransition>
  </>;
}
