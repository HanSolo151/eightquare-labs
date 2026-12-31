"use client";

import { useEffect } from "react";
import Button from "@/components/ui/Button";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("Dashboard page failed:", error); }, [error]);
  return <div role="alert" className="py-12">
    <h1 className="title">This page did not load.</h1>
    <p className="mt-3 max-w-lg text-base text-ink-2">Your games are safe. Try again, and if it keeps happening come back in a few minutes.</p>
    {error.digest && <p className="notation mt-2 text-xs text-ink-3">Reference {error.digest}</p>}
    <div className="mt-6 flex flex-wrap gap-2">
      <Button variant="primary" size="md" onClick={reset}>Try again</Button>
      <Button href="/dashboard/home" size="md">Go home</Button>
    </div>
  </div>;
}
