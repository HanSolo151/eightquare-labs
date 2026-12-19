"use client";
import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";

type Preferences = { username: string; chessComUsername: string | null; historyProviders: "lichess" | "chesscom" | "both" };
export default function HistoryPreferences() {
  const [value, setValue] = useState<Preferences>({ username: "", chessComUsername: "", historyProviders: "lichess" });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void fetch("/api/account/preferences").then((r) => r.json()).then((v: Preferences) => setValue({ ...v, chessComUsername: v.chessComUsername ?? "" })); }, []);
  async function save() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/account/preferences", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save settings");
      setValue(data); setMessage("History preference saved. Sync to import the selected games.");
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }
  return <section className="space-y-3 rounded-lg border border-white/10 p-4">
    <h2 className="text-sm font-medium text-neutral-200">Game history sources</h2>
    <div className="flex flex-wrap gap-2">{(["lichess", "chesscom", "both"] as const).map((source) => <Button key={source} type="button" variant={value.historyProviders === source ? "primary" : "ghost"} onClick={() => setValue({ ...value, historyProviders: source })}>{source === "chesscom" ? "Chess.com" : source === "both" ? "Both" : "Lichess"}</Button>)}</div>
    <div className="grid gap-2 sm:grid-cols-2"><label className="text-xs text-neutral-400">Lichess username<input className="mt-1 w-full rounded border border-white/15 bg-black px-3 py-2 text-sm text-white" value={value.username} onChange={(e) => setValue({ ...value, username: e.target.value })} /></label><label className="text-xs text-neutral-400">Chess.com username<input className="mt-1 w-full rounded border border-white/15 bg-black px-3 py-2 text-sm text-white" value={value.chessComUsername ?? ""} onChange={(e) => setValue({ ...value, chessComUsername: e.target.value })} /></label></div>
    <Button type="button" variant="primary" onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save sources"}</Button>{message && <p role="status" className="text-xs text-neutral-400">{message}</p>}
  </section>;
}
