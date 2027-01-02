"use client";
import { useState } from "react";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
export default function UpgradePage() {
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  async function go(path: string) { setBusy(true); setError(null); try { const response = await fetch(path, { method: "POST" }); const data = await response.json() as { url?: string; error?: string }; if (!response.ok || !data.url) throw new Error(data.error ?? "Billing is unavailable."); window.location.assign(data.url); } catch (cause) { setError(cause instanceof Error ? cause.message : "Billing is unavailable."); setBusy(false); } }
  return <div className="mx-auto max-w-xl space-y-5 py-8"><Card className="space-y-4 p-6"><p className="text-xs font-semibold uppercase tracking-wide text-baize">EightSquare Pro</p><h1 className="text-2xl font-semibold text-ink">Keep your whole practice loop open</h1><ul className="space-y-2 text-sm text-ink-2"><li>Unlimited daily spars and spaced retests</li><li>Full game archive and longitudinal What Changed</li><li>Weekly progress digest</li></ul>{error && <p role="alert" className="text-sm text-neg">{error}</p>}<div className="flex flex-wrap gap-2"><Button type="button" disabled={busy} onClick={() => void go("/api/billing/checkout")}>Upgrade to Pro</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => void go("/api/billing/portal")}>Manage subscription</Button></div></Card></div>;
}
