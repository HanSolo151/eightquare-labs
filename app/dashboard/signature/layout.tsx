import type { ReactNode } from "react";
import { SubTabs } from "@/components/dashboard/SubTabs";
import PageTransition from "@/components/dashboard/PageTransition";

const signatureTabs = [
  { href: "/dashboard/signature", label: "Overview" },
  { href: "/dashboard/signature/patterns", label: "Patterns" },
  { href: "/dashboard/signature/records", label: "Personal records" },
  { href: "/dashboard/signature/rivalries", label: "Rivalries" },
  { href: "/dashboard/signature/style-match", label: "Style Match" },
  { href: "/dashboard/practice/openings", label: "Opening paths" },
  { href: "/dashboard/signature/trends", label: "Game trends" },
] as const;

export default function SignatureLayout({ children }: { children: ReactNode }) {
  return <>
    <SubTabs items={signatureTabs} ariaLabel="Progress sections" hideOnRoot className="md:hidden" />
    <PageTransition>{children}</PageTransition>
  </>;
}
