"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import Button from "@/components/ui/Button";

export default function DemoSignIn() {
  const [opening, setOpening] = useState(false);
  return <div className="mt-8">
    <Button variant="primary" size="md" disabled={opening} onClick={() => { setOpening(true); void signIn("demo", { redirectTo: "/dashboard/home" }).catch(() => setOpening(false)); }}>{opening ? "Opening the demo…" : "Open the demo"}</Button>
    <p className="mt-4 max-w-sm text-sm text-ink-2">44 sample games. No account needed.</p>
  </div>;
}
