"use client";

import { useCallback, useEffect, useState } from "react";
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
      }
    } catch (error) {
      setChess({ step: "idle", username, error: error instanceof Error ? error.message : String(error), busy: false });
    }
  }

  async function verifyCode() {
    setChess((c) => ({ ...c, busy: true, error: undefined }));
    try {
      const res = await fetch("/api/chesscom/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: chess.username }),
      });
      const data = (await res.json()) as { bound?: boolean; error?: string };
      if (!res.ok || !data.bound) throw new Error(data.error ?? "Verification failed");
      setChess({ step: "done", username: chess.username, busy: false });
      void refresh();
      void autoSyncAfterBind();
    } catch (error) {
      setChess((c) => ({ ...c, busy: false, error: error instanceof Error ? error.message : String(error) }));
    }
  }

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
              <p className="text-xs text-neutral-500">@{lichess.platformId} linked{lichess.isVerified ? "" : " (pending)"}.</p>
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
              <p className="text-xs text-neutral-500">@{chesscom.platformId} linked.</p>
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
                    <p className="text-neutral-400">{chess.instructions}</p>
                    <div className="flex items-center gap-2">
                      <code className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-sm tracking-widest text-emerald-200">{chess.code}</code>
                      <Button
                        variant="ghost"
                        onClick={() => void navigator.clipboard.writeText(chess.code!)}
                      >
                        Copy
                      </Button>
                      <a href="https://www.chess.com/settings" target="_blank" rel="noreferrer" className="text-amber-200 hover:underline">
                        Open profile settings ↗
                      </a>
                    </div>
                    <Button variant="primary" onClick={() => void verifyCode()} disabled={chess.busy}>
                      {chess.busy ? "Verifying…" : "Verify"}
                    </Button>
                  </div>
                )}
                {chess.error && <p className="text-xs text-rose-300">{chess.error}</p>}
              </>
            )}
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
