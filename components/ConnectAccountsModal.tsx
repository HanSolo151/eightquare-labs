"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { runSyncBatches } from "@/lib/clientSync";

export interface ChessAccountSummary {
  provider: string;
  platformId: string;
  username: string;
  isVerified: boolean;
}

interface VerifyState {
  step: "idle" | "code" | "done";
  username: string;
  code?: string;
  instructions?: string;
  error?: string;
  busy: boolean;
}

const inputClass = "mt-1 w-full rounded-xl border border-white/15 bg-black/60 px-3.5 py-2.5 text-sm text-white outline-none transition placeholder:text-neutral-600 focus:border-white/40";

/**
 * Side-by-side Lichess / Chess.com account binding.
 * Lichess links via OAuth; Chess.com via the profile challenge-code flow.
 */
export default function ConnectAccountsModal({
  open,
  onClose,
  accounts: initialAccounts,
  autoOpened = false,
}: {
  open: boolean;
  onClose: () => void;
  accounts: ChessAccountSummary[];
  autoOpened?: boolean;
}) {
  const [accounts, setAccounts] = useState<ChessAccountSummary[]>(initialAccounts);
  const [chessInput, setChessInput] = useState("");
  const [chess, setChess] = useState<VerifyState>({ step: "idle", username: "", busy: false });
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [pgnText, setPgnText] = useState("");
  const [pgnColor, setPgnColor] = useState<"white" | "black">("white");
  const [pgnBusy, setPgnBusy] = useState(false);
  const [pgnMessage, setPgnMessage] = useState<string | null>(null);
  const [waitingVerify, setWaitingVerify] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const router = useRouter();

  const refresh = useCallback(async () => {
    const res = await fetch("/api/account/chess-accounts");
    if (res.ok) {
      const data = (await res.json()) as { accounts: ChessAccountSummary[] };
      setAccounts(data.accounts);
    }
  }, []);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  const lichess = accounts.find((a) => a.provider === "lichess");
  const chesscom = accounts.find((a) => a.provider === "chesscom");

  async function requestCode() {
    const username = chessInput.trim();
    if (!username) return;
    // Open Chess.com's settings in a popup while still inside the click
    // gesture — window.open after an await gets blocked by popup blockers.
    popupRef.current = window.open(
      "https://www.chess.com/settings/profile?section=details",
      "chesscom-bind",
      "popup,width=560,height=760",
    );
    setChess({ step: "idle", username, busy: true });
    try {
      const res = await fetch(`/api/chesscom/verify?username=${encodeURIComponent(username)}`);
      const data = (await res.json()) as { bound?: boolean; code?: string; instructions?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Lookup failed");
      if (data.bound) {
        setChess({ step: "done", username, busy: false });
        void refresh();
        void autoSyncAfterBind();
      } else {
        setChess({ step: "code", username, code: data.code, instructions: data.instructions, busy: false });
        setWaitingVerify(true);
        // Best-effort: get the code onto their clipboard so binding is
        // paste → save. May fail without a fresh user gesture — Copy button remains.
        if (data.code) void navigator.clipboard.writeText(data.code).catch(() => {});
      }
    } catch (error) {
      setChess({ step: "idle", username, error: error instanceof Error ? error.message : String(error), busy: false });
    }
  }

  async function verifyCode(silent = false) {
    if (!silent) setChess((c) => ({ ...c, busy: true, error: undefined }));
    try {
      const res = await fetch("/api/chesscom/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: chess.username }),
      });
      const data = (await res.json()) as { bound?: boolean; error?: string };
      if (!res.ok || !data.bound) {
        // Silent polls only care about success — surface errors manually.
        if (!silent) throw new Error(data.error ?? "Verification failed");
        return false;
      }
      popupRef.current?.close();
      popupRef.current = null;
      setWaitingVerify(false);
      setChess({ step: "done", username: chess.username, busy: false });
      void refresh();
      void autoSyncAfterBind();
      return true;
    } catch (error) {
      if (!silent) setChess((c) => ({ ...c, busy: false, error: error instanceof Error ? error.message : String(error) }));
      return false;
    }
  }

  // While the code step is showing, poll verification so the user never has
  // to click "Verify" — binding lands the moment the code hits their profile.
  useEffect(() => {
    if (!waitingVerify || chess.step !== "code" || !open) return;
    const timer = setInterval(() => {
      void verifyCode(true);
    }, 4000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitingVerify, chess.step, chess.username, open]);

  // Binding an account should start the whole pipeline immediately: sync
  // pulls the history (which enqueues engine eval for every game), so flags
  // begin appearing without the user hunting for a sync button.
  async function autoSyncAfterBind() {
    setSyncMessage("Account linked — importing your game history…");
    try {
      const { synced } = await runSyncBatches(5);
      setSyncMessage(`Imported ${synced} games — analysis is queued and running.`);
    } catch {
      setSyncMessage("Account linked. Sync didn't finish — use Sync Games to retry.");
    }
  }

  async function importPgn() {
    setPgnBusy(true);
    setPgnMessage(null);
    try {
      const res = await fetch("/api/games/import-pgn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pgn: pgnText, playerColor: pgnColor }),
      });
      const data = (await res.json()) as { ok?: boolean; duplicate?: boolean; moves?: number; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Import failed");
      setPgnMessage(data.duplicate ? "Already in your archive — nothing new added." : `Imported ${data.moves ?? 0} moves — analysis is queued.`);
      setPgnText("");
      router.refresh();
    } catch (error) {
      setPgnMessage(error instanceof Error ? error.message : "Import failed");
    } finally {
      setPgnBusy(false);
    }
  }

  async function forgetAccount(provider: "lichess" | "chesscom") {
    const label = provider === "lichess" ? "Lichess" : "Chess.com";
    if (!window.confirm(`Unlink your ${label} account? Your imported games stay in your archive — only future syncing stops.`)) return;
    setSyncMessage(null);
    try {
      const res = await fetch(`/api/account/chess-accounts?provider=${provider}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not unlink");
      await refresh();
      setSyncMessage(`${label} unlinked. Your games are still in your archive.`);
    } catch (error) {
      setSyncMessage(error instanceof Error ? error.message : "Could not unlink");
    }
  }

  async function syncGames() {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = (await res.json()) as { synced?: number; error?: string; historyBackfillComplete?: boolean };
      if (!res.ok) throw new Error(data.error ?? "Sync failed");
      setSyncMessage(`Synced ${data.synced ?? 0} new games${data.historyBackfillComplete ? "" : " (backfill in progress — sync again for more)"}.`);
    } catch (error) {
      setSyncMessage(error instanceof Error ? error.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Connect chess accounts">
      <Card className="w-full max-w-2xl space-y-5 p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-medium">Connect your chess accounts</h2>
            <p className="mt-1 text-xs text-neutral-500">
              {autoOpened
                ? "Link Lichess or Chess.com to bring your games and progress together."
                : "Manage which platforms feed your analytics."}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-neutral-500 hover:text-white">✕</button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {/* Lichess */}
          <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Lichess</h3>
              {lichess?.isVerified && <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] uppercase tracking-wide text-emerald-300">Verified: @{lichess.username}</span>}
            </div>
            {lichess ? (
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-neutral-500">@{lichess.platformId} linked{lichess.isVerified ? "" : " (pending)"}.</p>
                <button onClick={() => void forgetAccount("lichess")} className="text-[11px] text-neutral-500 underline-offset-2 hover:text-rose-300 hover:underline">
                  Forget
                </button>
              </div>
            ) : (
              <Button variant="primary" onClick={() => signIn("lichess", { callbackUrl: "/dashboard/home?bound=lichess" })}>
                Connect Lichess
              </Button>
            )}
          </div>

          {/* Chess.com */}
          <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Chess.com</h3>
              {chesscom?.isVerified && <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] uppercase tracking-wide text-emerald-300">Verified: @{chesscom.username}</span>}
            </div>
            {chesscom ? (
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-neutral-500">@{chesscom.platformId} linked.</p>
                <button onClick={() => void forgetAccount("chesscom")} className="text-[11px] text-neutral-500 underline-offset-2 hover:text-rose-300 hover:underline">
                  Forget
                </button>
              </div>
            ) : chess.step === "done" ? (
              <p className="text-xs text-emerald-300">@{chess.username} verified and linked.</p>
            ) : (
              <>
                <input
                  className={inputClass}
                  placeholder="Chess.com username"
                  value={chessInput}
                  onChange={(e) => setChessInput(e.target.value)}
                  disabled={chess.busy}
                />
                {chess.step !== "code" && (
                  <Button variant="primary" onClick={() => void requestCode()} disabled={chess.busy || !chessInput.trim()}>
                    {chess.busy ? "Checking…" : "Get verification code"}
                  </Button>
                )}
                {chess.step === "code" && chess.code && (
                  <div className="space-y-2 rounded-xl border border-white/10 bg-black/40 p-3 text-xs">
                    <p className="text-neutral-400">
                      {popupRef.current && !popupRef.current.closed
                        ? "Chess.com profile details opened in the popup — paste this code into the Location field and save. We'll detect it automatically."
                        : "Open Chess.com profile details, paste this code into the Location field, and save. We'll detect it automatically."}
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-sm tracking-widest text-emerald-200">{chess.code}</code>
                      <Button
                        variant="ghost"
                        onClick={() => void navigator.clipboard.writeText(chess.code!)}
                      >
                        Copy
                      </Button>
                      {(!popupRef.current || popupRef.current.closed) && (
                        <a href="https://www.chess.com/settings/profile?section=details" target="_blank" rel="noreferrer" className="text-amber-200 hover:underline">
                          Open profile settings ↗
                        </a>
                      )}
                    </div>
                    <p className="text-[11px] text-neutral-500">
                      {waitingVerify ? "Listening for the code on your profile…" : "Verification paused."}
                    </p>
                    <div className="flex gap-2">
                      <Button variant="primary" onClick={() => void verifyCode()} disabled={chess.busy}>
                        {chess.busy ? "Verifying…" : "Verify now"}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setWaitingVerify(false);
                          setChess({ step: "idle", username: "", busy: false });
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
                {chess.error && <p className="text-xs text-rose-300">{chess.error}</p>}
              </>
            )}
          </div>

          {/* PGN import */}
          <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:col-span-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Import a PGN</h3>
              <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] uppercase tracking-wide text-neutral-400">No account needed</span>
            </div>
            <p className="text-xs text-neutral-500">Paste a game from Chess.com, Lichess, or any PGN source. Which side did you play?</p>
            <div className="flex gap-2">
              {(["white", "black"] as const).map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setPgnColor(color)}
                  className={`rounded-full px-4 py-1.5 text-xs capitalize transition ${pgnColor === color ? "bg-white text-neutral-950" : "border border-white/15 text-neutral-400 hover:text-white"}`}
                >
                  {color}
                </button>
              ))}
            </div>
            <textarea
              value={pgnText}
              onChange={(event) => setPgnText(event.target.value)}
              placeholder="[Event ...]&#10;[White ...]&#10;[Black ...]&#10;&#10;1. e4 e5 2. Nf3 …"
              rows={5}
              className="w-full rounded-xl border border-white/15 bg-black/60 px-3.5 py-2.5 font-mono text-xs text-white outline-none transition placeholder:text-neutral-600 focus:border-white/40"
            />
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] text-neutral-600">One game per import · analysis queues automatically</p>
              <Button variant="primary" onClick={() => void importPgn()} disabled={pgnBusy || !pgnText.trim()}>
                {pgnBusy ? "Importing…" : "Import game"}
              </Button>
            </div>
            {pgnMessage && <p className="text-xs text-neutral-400">{pgnMessage}</p>}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 pt-4">
          <div className="text-xs text-neutral-500">
            {syncMessage ?? "Sync pulls new games from every verified account."}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Close</Button>
            <Button variant="primary" onClick={() => void syncGames()} disabled={syncing || accounts.filter((a) => a.isVerified).length === 0}>
              {syncing ? "Syncing…" : "Sync Games"}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
