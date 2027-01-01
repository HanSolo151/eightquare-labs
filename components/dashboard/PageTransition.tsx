"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

export default function PageTransition({
  children,
  scope = "route",
}: {
  children: ReactNode;
  scope?: "section" | "route";
}) {
  const pathname = usePathname();
  const segments = (pathname ?? "").split("/").filter(Boolean);
  const transitionKey = scope === "section" ? segments[1] ?? "dashboard" : pathname ?? "dashboard";
  const className = scope === "section" ? "dashboard-section-transition" : "dashboard-subroute-transition";

  return <div key={transitionKey} className={className}>{children}</div>;
}
