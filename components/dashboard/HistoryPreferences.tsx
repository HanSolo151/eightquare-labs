"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Pill from "@/components/ui/Pill";

type Provider = "lichess" | "chesscom" | "both";
type Preferences = { username: string; chessComUsername: string | null; historyProviders: Provider };

const providerCopy = {
  lichess: { label: "Lichess", detail: "OAuth account and rated game history", dot: "bg-emerald-300" },
  chesscom: { label: "Chess.com", detail: "Public game archive by username", dot: "bg-sky-300" },
  both: { label: "Both platforms", detail: "One combined analysis archive", dot: "bg-amber-300" },
} as const;

export default function HistoryPreferences({ preview = false }: { preview?: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [value, setValue] = useState<Preferences>({ username: "", chessComUsername: "", historyProviders: "lichess" });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState<number | null>(null);

  useEffect(() => {
    if (preview) return;
    void fetch("/api/account/preferences", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: Preferences) => setValue({ ...data, chessComUsername: data.chessComUsername ?? "" }));
  }, [preview]);

  const selected = useMemo(() => providerCopy[value.historyProviders], [value.historyProviders]);
  const hasLichess = value.historyProviders === "lichess" || value.historyProviders === "both";
  const hasChessCom = value.historyProviders === "chesscom" || value.historyProviders === "both";
  const usernamesReady = (!hasLichess || Boolean(value.username.trim())) && (!hasChessCom || Boolean(value.chessComUsername?.trim()));

  async function persistPreferences() {
    if (preview) return;
    const response = await fetch("/api/account/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(value),
    });
    const data = await response.json() as Preferences & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "Could not save game sources");
    setValue({ ...data, chessComUsername: data.chessComUsername ?? "" });
  }

  async function saveAndContinue() {
    setBusy(true); setMessage("");
    try { await persistPreferences(); setMessage("Sources saved. Your archive is ready to sync."); setStep(4); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }

  async function syncGames() {
    setSyncing(true); setMessage("");
    try {
      await persistPreferences();
      if (preview) {
        setSynced(0);
        setMessage("Preview mode: source selection is ready. Sign in later to import real games.");
        return;
      }
      const response = await fetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ force: true }) });
      const data = await response.json() as { synced?: number; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not sync games");
      setSynced(data.synced ?? 0); setMessage(`${data.synced ?? 0} games imported from ${selected.label.toLowerCase()}.`); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setSyncing(false); }
  }

  return <Card as="section" className="space-y-6 border-l-2 border-l-amber-300/70 p-5 sm:p-6" aria-labelledby="history-sources-title">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="text-[10px] uppercase tracking-[0.24em] text-amber-200/80">Game history / setup</p><h2 id="history-sources-title" className="mt-2 text-xl text-neutral-100">Build your analysis archive</h2><p className="mt-2 max-w-2xl text-xs leading-5 text-neutral-500">Bring Lichess and Chess.com games into one Eightsquare workspace.</p></div>
      <Pill variant={synced !== null ? "positive" : "neutral"}>{synced !== null ? "synced" : `step ${step} / 4`}</Pill>
    </div>

    <ol className="grid gap-2 text-[10px] uppercase tracking-[0.16em] text-neutral-600 sm:grid-cols-4" aria-label="Import steps">
      {["Source", "Accounts", "Review", "Sync"].map((label, index) => <li key={label} className={`border-t pt-2 ${step >= index + 1 ? "border-amber-300/70 text-amber-100" : "border-white/10"}`}>{String(index + 1).padStart(2, "0")} · {label}</li>)}
    </ol>

    {step === 1 && <div className="space-y-3"><p className="text-sm text-neutral-300">Where should Eightsquare look for games?</p><div className="grid gap-3 md:grid-cols-3">{(["lichess", "chesscom", "both"] as const).map((provider) => { const item = providerCopy[provider]; const active = value.historyProviders === provider; return <button key={provider} type="button" onClick={() => setValue({ ...value, historyProviders: provider })} aria-pressed={active} className={`rounded-lg border p-4 text-left transition-colors ${active ? "border-amber-300/50 bg-amber-300/10" : "border-white/10 bg-black/20 hover:border-white/25"}`}><span className="flex items-center gap-2 text-sm text-neutral-100"><i aria-hidden="true" className={`size-2 rounded-full ${item.dot}`} />{item.label}</span><span className="mt-2 block text-[11px] leading-5 text-neutral-500">{item.detail}</span></button>; })}</div><div className="pt-2"><Button type="button" variant="primary" onClick={() => setStep(2)}>Continue to accounts →</Button></div></div>}

    {step === 2 && <div className="space-y-4"><div><p className="text-sm text-neutral-300">Enter the usernames to import.</p><p className="mt-1 text-xs text-neutral-600">Chess.com uses its public game archive. Lichess remains connected through your app authentication.</p></div><div className="grid gap-3 md:grid-cols-2">{hasLichess && <label className="block rounded-lg border border-emerald-300/20 bg-emerald-300/[0.04] p-4"><span className="text-sm text-neutral-100">Lichess username</span><span className="mt-1 block text-[11px] text-neutral-500">Your connected Lichess history</span><input value={value.username} onChange={(event) => setValue({ ...value, username: event.target.value })} placeholder="e.g. brino" className="mt-3 w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none placeholder:text-neutral-700 focus:border-emerald-200/50" /></label>}{hasChessCom && <label className="block rounded-lg border border-sky-300/20 bg-sky-300/[0.04] p-4"><span className="text-sm text-neutral-100">Chess.com username</span><span className="mt-1 block text-[11px] text-neutral-500">Public games from Chess.com</span><input value={value.chessComUsername ?? ""} onChange={(event) => setValue({ ...value, chessComUsername: event.target.value })} placeholder="e.g. Hikaru" className="mt-3 w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none placeholder:text-neutral-700 focus:border-sky-200/50" /></label>}</div><div className="flex flex-wrap gap-2 pt-2"><Button type="button" variant="ghost" onClick={() => setStep(1)}>← Back</Button><Button type="button" variant="primary" disabled={!usernamesReady} onClick={() => setStep(3)}>Review sources →</Button></div></div>}

    {step === 3 && <div className="space-y-4"><div><p className="text-sm text-neutral-300">Review your analysis sources.</p><p className="mt-1 text-xs text-neutral-600">Both archives will be normalized into the same saved-game format.</p></div><Card variant="muted" className="space-y-3 p-4"><div className="flex items-center justify-between gap-3"><span className="text-xs uppercase tracking-[0.18em] text-neutral-500">Selected sources</span><Pill variant="primary">{selected.label}</Pill></div>{hasLichess && <p className="text-sm text-neutral-200"><span className="text-emerald-300">Lichess</span> · {value.username}</p>}{hasChessCom && <p className="text-sm text-neutral-200"><span className="text-sky-300">Chess.com</span> · {value.chessComUsername}</p>}</Card><div className="flex flex-wrap gap-2 pt-2"><Button type="button" variant="ghost" onClick={() => setStep(2)}>← Edit accounts</Button><Button type="button" variant="primary" disabled={busy} onClick={() => void saveAndContinue()}>{busy ? "Saving…" : "Save and continue →"}</Button></div></div>}

    {step === 4 && <div className="space-y-4"><div><p className="text-sm text-neutral-300">Your archive is configured.</p><p className="mt-1 text-xs text-neutral-600">Sync now to fetch games from {selected.label.toLowerCase()} and make them available in the analysis window.</p></div><div className="flex flex-wrap gap-2"><Button type="button" variant="primary" disabled={syncing} onClick={() => void syncGames()}>{syncing ? "Syncing games…" : "Sync selected games →"}</Button><Button href="/dashboard/games" variant="secondary">Open analysis archive</Button></div></div>}
    {message && <p role="status" className="border-t border-white/[0.08] pt-4 text-xs text-neutral-400">{message}</p>}
  </Card>;
}
