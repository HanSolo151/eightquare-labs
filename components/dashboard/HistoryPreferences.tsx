"use client";
import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";

type Preferences = { username: string; chessComUsername: string | null; historyProviders: "lichess" | "chesscom" | "both" };
export default function HistoryPreferences() {
  const [value, setValue] = useState<Preferences>({ username: "", chessComUsername: "", historyProviders: "lichess" });
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void fetch("/api/account/preferences").then(async (r) => {
      if (!r.ok) throw new Error(`Could not load preferences (${r.status}).`);
      return await r.json() as Preferences;
    }).then((v) => {
      if (!active) return;
      setValue({ ...v, chessComUsername: v.chessComUsername ?? "" });
      setLoaded(true);
    }).catch(() => {
      if (active) setLoadFailed(true);
    });
    return () => { active = false; };
  }, []);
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
  return <section className="space-y-3 rounded-2xl border border-line bg-card p-5 backdrop-blur-sm">
    <h2 className="text-sm font-medium text-ink">Game history sources</h2>
    {!loaded && <p role="status" className="text-xs text-mute">{loadFailed ? "Could not load saved preferences." : "Loading saved preferences…"}</p>}
    <div className="flex flex-wrap gap-2">{(["lichess", "chesscom", "both"] as const).map((source) => <Button key={source} type="button" variant={value.historyProviders === source ? "primary" : "ghost"} disabled={!loaded} onClick={() => setValue({ ...value, historyProviders: source })}>{source === "chesscom" ? "Chess.com" : source === "both" ? "Both" : "Lichess"}</Button>)}</div>
    <div className="grid gap-2 sm:grid-cols-2"><label className="text-xs text-mute">Lichess username<input disabled={!loaded} className="mt-1.5 w-full rounded-xl border border-line-strong bg-paper/60 px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-line-strong disabled:opacity-50" value={value.username} onChange={(e) => setValue({ ...value, username: e.target.value })} /></label><label className="text-xs text-mute">Chess.com username<input disabled={!loaded} className="mt-1.5 w-full rounded-xl border border-line-strong bg-paper/60 px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-line-strong disabled:opacity-50" value={value.chessComUsername ?? ""} onChange={(e) => setValue({ ...value, chessComUsername: e.target.value })} /></label></div>
    <Button type="button" variant="primary" onClick={() => void save()} disabled={busy || !loaded}>{busy ? "Saving…" : "Save sources"}</Button>{message && <p role="status" className="text-xs text-mute">{message}</p>}
  </section>;
}
