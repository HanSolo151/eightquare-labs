import type { ReactNode } from "react";
import { SubTabs } from "@/components/dashboard/SubTabs";
import PageTransition from "@/components/dashboard/PageTransition";

const signatureGroups = [
  {
    label: "Study",
    items: [
      { href: "/dashboard/signature/render", label: "Signature game" },
      { href: "/dashboard/signature/patterns", label: "Patterns" },
      { href: "/dashboard/signature/trends", label: "Game trends" },
      { href: "/dashboard/practice/openings", label: "Opening paths" },
    ],
  },
  {
    label: "History",
    items: [
      { href: "/dashboard/signature/timeline", label: "Timeline" },
      { href: "/dashboard/signature/records", label: "Personal records" },
    ],
  },
  {
    label: "Matchups",
    items: [
      { href: "/dashboard/signature/rivalries", label: "Rivalries" },
      { href: "/dashboard/signature/style-match", label: "Style Match" },
    ],
  },
] as const;

export default function SignatureLayout({ children }: { children: ReactNode }) {
  return <>
    <SubTabs groups={signatureGroups} ariaLabel="Progress sections" hideOnExactPaths={["/dashboard/signature"]} />
    <PageTransition>{children}</PageTransition>
  </>;
}
