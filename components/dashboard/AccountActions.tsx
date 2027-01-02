"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import Button from "@/components/ui/Button";
import SectionHead from "@/components/ui/SectionHead";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { clearOfflineSparCache } from "@/lib/spar/offlineCache";

export default function AccountActions() {
  const [leaving, setLeaving] = useState(false);
  async function leave() {
    setLeaving(true);
    await clearOfflineSparCache();
    navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_PRIVATE_SPAR_CACHE" });
    try { await signOut({ redirectTo: "/login" }); }
    catch { setLeaving(false); }
  }
  return <section>
    <SectionHead title="This device" />
    <div className="mt-4 divide-y divide-line border-y border-line text-sm">
      <div className="flex min-h-16 items-center justify-between gap-6 py-2">
        <span><span className="block font-medium">Light or dark</span><span className="text-ink-2">Follows your device until you choose.</span></span>
        <ThemeToggle />
      </div>
      <div className="flex min-h-16 items-center justify-between gap-6 py-2">
        <span><span className="block font-medium">Sign out</span><span className="text-ink-2">Your saved games and progress stay in your account.</span></span>
        <Button size="md" disabled={leaving} onClick={() => void leave()}>{leaving ? "Signing out…" : "Sign out"}</Button>
      </div>
    </div>
  </section>;
}
